import WebSocket from 'ws';

/**
 * 50-client WebSocket load & reconnect-replay verifier.
 *
 * Usage:
 *   npm run loadtest -- http://localhost:3000
 *   TARGET_URL=https://krikbuzz-live.onrender.com npm run loadtest
 */
const targetHttp = (process.argv[2] || process.env.TARGET_URL || 'http://localhost:3000').replace(/\/+$/, '');
const matchId = process.env.MATCH_ID || 'demo';
const TOTAL_CLIENTS = 50;
const DROP_COUNT = 10;
const WAIT_LIVE_BALLS = 4;
const WAIT_AFTER_DROP_BALLS = 3;
const MAX_SPREAD_MS = 1000;

const wsBase = targetHttp.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');

interface ClientRecord {
  id: number;
  ws: WebSocket;
  seqs: number[];
  arrivalBySeq: Map<number, number>;
  lastSeq: number;
  dropped: boolean;
  reconnected: boolean;
  preDropLastSeq: number;
  postReconnectSeqs: number[];
}

function connectClient(id: number, sinceSeq = 0): Promise<ClientRecord> {
  return new Promise((resolve, reject) => {
    const url = `${wsBase}/ws?matchId=${encodeURIComponent(matchId)}&since=${sinceSeq}`;
    const ws = new WebSocket(url);
    const rec: ClientRecord = {
      id,
      ws,
      seqs: [],
      arrivalBySeq: new Map(),
      lastSeq: sinceSeq,
      dropped: false,
      reconnected: sinceSeq > 0,
      preDropLastSeq: 0,
      postReconnectSeqs: [],
    };
    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(String(data)) as { type?: string; seq?: number };
        if (msg.type === 'ball' && typeof msg.seq === 'number') {
          const now = Date.now();
          rec.seqs.push(msg.seq);
          if (!rec.arrivalBySeq.has(msg.seq)) rec.arrivalBySeq.set(msg.seq, now);
          if (msg.seq > rec.lastSeq) rec.lastSeq = msg.seq;
          if (rec.reconnected) rec.postReconnectSeqs.push(msg.seq);
        }
      } catch {
        // ignore non-JSON
      }
    });
    ws.once('open', () => resolve(rec));
    ws.once('error', (err) => reject(err));
  });
}

async function waitFor(cond: () => boolean, timeoutMs: number, label: string): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (cond()) return;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for: ${label}`);
}

async function run() {
  console.log(`\nKrikbuzz Load Test -> ${targetHttp} (match=${matchId}, clients=${TOTAL_CLIENTS})`);

  // 1. Health check
  const health = await fetch(`${targetHttp}/api/health`);
  if (!health.ok) throw new Error(`Health check failed: HTTP ${health.status}`);
  console.log('PASS health check');

  // 2. Open 50 concurrent WS clients
  const clients = await Promise.all(
    Array.from({ length: TOTAL_CLIENTS }, (_, i) => connectClient(i + 1, 0))
  );
  console.log(`Connected ${clients.length} WS clients`);

  // 3. Collect at least WAIT_LIVE_BALLS live balls across all clients
  const baselineCount = () => Math.min(...clients.map((c) => c.arrivalBySeq.size));
  await waitFor(
    () => baselineCount() >= WAIT_LIVE_BALLS,
    30_000,
    `${WAIT_LIVE_BALLS} live balls across all ${TOTAL_CLIENTS} clients`
  );

  // 4. Compute per-seq fan-out latency spread across all 50 clients
  const commonSeqs = Array.from(clients[0].arrivalBySeq.keys()).filter((seq) =>
    clients.every((c) => c.arrivalBySeq.has(seq))
  );

  let maxSpreadMs = 0;
  for (const seq of commonSeqs) {
    const times = clients.map((c) => c.arrivalBySeq.get(seq)!);
    const spread = Math.max(...times) - Math.min(...times);
    if (spread > maxSpreadMs) maxSpreadMs = spread;
  }

  console.log(`Measured ${commonSeqs.length} shared seqs across ${TOTAL_CLIENTS} clients; max fan-out spread = ${maxSpreadMs}ms`);
  if (maxSpreadMs >= MAX_SPREAD_MS) {
    throw new Error(`Fan-out spread ${maxSpreadMs}ms exceeded ${MAX_SPREAD_MS}ms budget`);
  }

  // 5. Drop 10 clients while match continues
  const dropped = clients.slice(0, DROP_COUNT);
  const survivors = clients.slice(DROP_COUNT);
  const dropSeqByClient = new Map<number, number>();
  for (const c of dropped) {
    c.dropped = true;
    dropSeqByClient.set(c.id, c.lastSeq);
    c.ws.close();
  }
  const maxDropSeq = Math.max(...dropSeqByClient.values());
  console.log(`Dropped ${DROP_COUNT} clients at seq <= ${maxDropSeq}; waiting for ${WAIT_AFTER_DROP_BALLS} more balls...`);

  await waitFor(
    () => survivors[0].lastSeq >= maxDropSeq + WAIT_AFTER_DROP_BALLS,
    30_000,
    `${WAIT_AFTER_DROP_BALLS} balls after disconnect`
  );
  const targetSeqNow = survivors[0].lastSeq;

  // 6. Reconnect dropped 10 clients with their saved lastSeq
  const reconnected: ClientRecord[] = [];
  for (const old of dropped) {
    const saved = dropSeqByClient.get(old.id)!;
    const nc = await connectClient(old.id, saved);
    nc.preDropLastSeq = saved;
    reconnected.push(nc);
  }

  // Wait until reconnected clients catch up AND receive at least 1 more live ball
  await waitFor(
    () => reconnected.every((c) => c.lastSeq >= targetSeqNow + 1),
    25_000,
    'reconnected clients to receive missed + live balls'
  );

  // 7. Assert strict ascending order, no duplicates, no gaps after saved seq
  for (const c of reconnected) {
    const expectedStart = c.preDropLastSeq + 1;
    const got = c.postReconnectSeqs;
    if (got.length === 0) throw new Error(`Client ${c.id} received zero balls on reconnect`);
    if (got[0] !== expectedStart) {
      throw new Error(`Client ${c.id} gap on reconnect: expected first=${expectedStart}, got=${got[0]} (all=${got.join(',')})`);
    }
    for (let i = 1; i < got.length; i++) {
      if (got[i] !== got[i - 1] + 1) {
        throw new Error(`Client ${c.id} ordering/dupe failure: ${got.join(',')}`);
      }
    }
  }

  // Close all sockets cleanly
  for (const c of [...survivors, ...reconnected]) {
    c.ws.close();
  }

  console.log(`PASS reconnect replay: all ${DROP_COUNT} reconnected clients received missed balls strictly in order BEFORE live balls (no gaps, no duplicates).`);
  console.log(`\nRESULT: PASS (maxSpread=${maxSpreadMs}ms < ${MAX_SPREAD_MS}ms)\n`);
}

run().catch((err) => {
  console.error('\nRESULT: FAIL -', err instanceof Error ? err.message : err);
  process.exit(1);
});
