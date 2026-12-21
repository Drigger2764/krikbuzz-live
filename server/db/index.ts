import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface QueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number | null;
}

export interface DbClient {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<QueryResult<T>>;
  release(): void;
}

export interface Db {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<QueryResult<T>>;
  connect(): Promise<DbClient>;
  transaction<T>(fn: (client: DbClient) => Promise<T>): Promise<T>;
  close(): Promise<void>;
  kind: 'pg' | 'pglite';
}

function wrapPool(pool: pg.Pool): Db {
  const db: Db = {
    kind: 'pg',
    async query<T = Record<string, unknown>>(text: string, params?: unknown[]) {
      const res = await pool.query(text, params);
      return { rows: res.rows as T[], rowCount: res.rowCount };
    },
    async connect(): Promise<DbClient> {
      const client = await pool.connect();
      return {
        async query<T = Record<string, unknown>>(text: string, params?: unknown[]) {
          const res = await client.query(text, params);
          return { rows: res.rows as T[], rowCount: res.rowCount };
        },
        release() {
          client.release();
        },
      };
    },
    async transaction<T>(fn: (client: DbClient) => Promise<T>): Promise<T> {
      const client = await db.connect();
      try {
        await client.query('BEGIN');
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
    async close() {
      await pool.end();
    },
  };
  return db;
}

/**
 * Production always connects to Postgres via DATABASE_URL (e.g. Neon).
 * When DATABASE_URL is empty (tests / zero-config local dev), we dynamically
 * load PGlite (real Postgres compiled to WASM) so the exact same SQL schema,
 * transactions, and UNIQUE constraints execute identically.
 */
export async function createDb(databaseUrl?: string, pgliteDataDir?: string): Promise<Db> {
  if (databaseUrl && databaseUrl.trim().length > 0) {
    const needsSsl =
      databaseUrl.includes('neon.tech') ||
      databaseUrl.includes('sslmode=require') ||
      databaseUrl.includes('render.com');
    const pool = new pg.Pool({
      connectionString: databaseUrl,
      max: 15,
      idleTimeoutMillis: 30_000,
      ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
    });
    return wrapPool(pool);
  }

  // Dynamic import keeps PGlite out of production runtime requirements when DATABASE_URL is set.
  const { PGlite } = await import('@electric-sql/pglite');
  const pgLite = pgliteDataDir ? new PGlite(pgliteDataDir) : new PGlite();
  await pgLite.waitReady;

  // PGlite runs on one connection, so serialize transactions with a promise mutex
  // to mirror Postgres row-level locking semantics under concurrent requests.
  let txLock: Promise<void> = Promise.resolve();
  const withLock = async <T>(fn: () => Promise<T>): Promise<T> => {
    const prev = txLock;
    let releaseLock!: () => void;
    txLock = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      releaseLock();
    }
  };

  const rawClient: DbClient = {
    async query<T = Record<string, unknown>>(text: string, params?: unknown[]) {
      const res = await pgLite.query<T>(text, params);
      return { rows: res.rows, rowCount: res.affectedRows ?? res.rows.length };
    },
    release() {
      // single in-process connection
    },
  };

  return {
    kind: 'pglite',
    async query<T = Record<string, unknown>>(text: string, params?: unknown[]) {
      return withLock(() => rawClient.query<T>(text, params));
    },
    async connect(): Promise<DbClient> {
      return rawClient;
    },
    async transaction<T>(fn: (client: DbClient) => Promise<T>): Promise<T> {
      return withLock(async () => {
        await rawClient.query('BEGIN');
        try {
          const result = await fn(rawClient);
          await rawClient.query('COMMIT');
          return result;
        } catch (err) {
          await rawClient.query('ROLLBACK');
          throw err;
        }
      });
    },
    async close() {
      await pgLite.close();
    },
  };
}

export async function runMigrations(db: Db): Promise<void> {
  const candidateLocal = path.join(__dirname, 'migrations');
  const candidateSrc = path.resolve(process.cwd(), 'server', 'db', 'migrations');
  const migrationsDir = fs.existsSync(candidateLocal) ? candidateLocal : candidateSrc;
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    // Split on semicolons carefully so both pg and pglite handle multi-statement scripts reliably.
    const statements = sql
      .split(';')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    for (const stmt of statements) {
      await db.query(stmt);
    }
  }
}

export function isUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: string }).code;
  return code === '23505';
}
