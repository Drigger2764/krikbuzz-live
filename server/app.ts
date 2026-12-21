import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { createAuthRouter } from './auth/routes.js';
import type { Db } from './db/index.js';
import { createMatchesRouter, type MatchesRouterDeps } from './routes/matches.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface CreateAppOptions extends MatchesRouterDeps {
  db: Db;
  jwtSecret: string;
  authRateLimitMax?: number;
  extraRouters?: Array<{ path: string; router: express.Router }>;
  clientDistPath?: string;
}

export function createApp(options: CreateAppOptions): Express {
  const app = express();

  app.set('trust proxy', 1);
  app.use(
    helmet({
      // Allow inline styles/data URIs for SVG icons and self-hosted fonts/charts.
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
    })
  );
  app.use(express.json({ limit: '64kb' }));

  // Malformed JSON error shape must always be {"error":"..."}.
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err && typeof err === 'object' && 'type' in err && (err as { type: string }).type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid JSON body' });
      return;
    }
    next(err);
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/auth', createAuthRouter(options.db, options.jwtSecret, options.authRateLimitMax ?? 60));
  app.use('/api/matches', createMatchesRouter(options));

  if (options.extraRouters) {
    for (const extra of options.extraRouters) {
      app.use(extra.path, extra.router);
    }
  }

  // API 404 handler always returns JSON {"error":"..."}
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint not found' });
  });

  // Serve built React SPA from the same origin when client/dist exists.
  const defaultDist = path.resolve(__dirname, '..', '..', 'client', 'dist');
  const distPath = options.clientDistPath ?? (fs.existsSync(defaultDist) ? defaultDist : path.resolve(__dirname, '..', 'client', 'dist'));
  if (fs.existsSync(distPath)) {
    app.use(express.static(distPath, { index: false }));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/ws')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Catch-all error handler keeps error envelope consistent.
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
