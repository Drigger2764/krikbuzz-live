import http from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { MemoryPubSub } from '../server/hub/pubsub.js';
import { WsHub } from '../server/hub/wsHub.js';
import type { BallRecord } from '../server/types.js';

function makeBall(seq: number): BallRecord {
  return {
    match_id: 'demo',
    seq,
    game: 1,
    innings: 1,
    over: Math.floor((seq - 1) / 6) + 1,
    ball_in_over: ((seq - 1) % 6) + 1,
    legal: true,
    batter: 'Aarav Kulkarni',
    bowler: 'Imran Qureshi',
    runs_bat: 1,
    extras: 0,
    extra_type: null,
    wicket: false,
    wicket_type: null,
    dismissed: null,
    commentary: null,
    created_at: new Date().toISOString(),
  };
}

describe('WsHub reconnect ordering and deduplication', () => {
  let server: http.Server | null = null;
  let hub: WsHub | null = null;

  afterEach(async () => {
    await hub?.close();
    if (server) {
      await new Promise<void>((resolve) => server?.close(() => resolve()));
      server = null;
    }
  });

  it('delivers missed DB balls first, buffers live balls during DB fetch, and skips duplicates', async () => {
    const pubsub = new MemoryPubSub();
    let releaseDbFetch!: () => void;
    const dbFetchGate = new Promise<void>((resolve) => {
      releaseDbFetch = resolve;
    });

    const dbBalls = [makeBall(4), makeBall(5), makeBall(6)];
    hub = new WsHub({
      pubsub,
      jwtSecret: 'test-secret-key',
      fetchMissedBalls: async (_matchId, sinceSeq) => {
        await dbFetchGate;
        return dbBalls.filter((b) => b.seq > sinceSeq);
      },
    });

    server = http.createServer();
    hub.attach(server);
    await new Promise<void>((resolve) => server!.listen(0, resolve));
    const port = (server.address() as { port: number }).port;

    const receivedSeqs: number[] = [];
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&since=3`);
    ws.on('message', (data) => {
      const msg = JSON.parse(String(data)) as { type: string; seq?: number };
      if (msg.type === 'ball' && typeof msg.seq === 'number') {
        receivedSeqs.push(msg.seq);
      }
    });
    await new Promise<void>((resolve) => ws.once('open', resolve));

    // Give the hub a tick to register the socket in buffering mode before publishing.
    await new Promise((r) => setTimeout(r, 30));

    // Publish overlapping seq 5 & 6 plus new seq 7 while DB replay is still in flight.
    await hub.publishBall('demo', makeBall(5));
    await hub.publishBall('demo', makeBall(6));
    await hub.publishBall('demo', makeBall(7));

    // Now unblock the DB replay fetch.
    releaseDbFetch();
    await new Promise((r) => setTimeout(r, 60));

    // Publish another live ball after transition to live mode.
    await hub.publishBall('demo', makeBall(8));
    await new Promise((r) => setTimeout(r, 40));

    ws.close();
    expect(receivedSeqs).toEqual([4, 5, 6, 7, 8]);
  });

  it('rejects malformed JWT query param with close code 4401', async () => {
    const pubsub = new MemoryPubSub();
    hub = new WsHub({
      pubsub,
      jwtSecret: 'test-secret-key',
      fetchMissedBalls: async () => [],
    });
    server = http.createServer();
    hub.attach(server);
    await new Promise<void>((resolve) => server!.listen(0, resolve));
    const port = (server.address() as { port: number }).port;

    const closeCode = await new Promise<number>((resolve) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?matchId=demo&token=bad.jwt.here`);
      ws.on('close', (code) => resolve(code));
    });
    expect(closeCode).toBe(4401);
  });
});
