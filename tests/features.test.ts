import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AskService } from '../server/ai/ask.js';
import { SummaryService } from '../server/ai/summary.js';
import { createApp } from '../server/app.js';
import { ChatService } from '../server/chat/service.js';
import { MatchSimulator } from '../server/cricket/simulator.js';
import { createDb, runMigrations, type Db } from '../server/db/index.js';
import { seedDatabase } from '../server/db/seed.js';
import { MemoryPubSub } from '../server/hub/pubsub.js';
import { WsHub } from '../server/hub/wsHub.js';
import { PredictionService } from '../server/predictions/service.js';

describe('Phase 2 feature tests (predictions, chat, moderation, rate-limit, ask)', () => {
  let db: Db;
  let app: ReturnType<typeof createApp>;
  let predictions: PredictionService;
  let hub: WsHub;
  let simulator: MatchSimulator;
  let fanToken = '';
  let adminToken = '';

  const JWT_SECRET = 'phase2-test-secret';

  beforeAll(async () => {
    db = await createDb();
    await runMigrations(db);
    await seedDatabase(db, 'admin@p2.local', 'AdminPass123!');

    const pubsub = new MemoryPubSub();
    hub = new WsHub({ pubsub, fetchMissedBalls: async () => [], jwtSecret: JWT_SECRET });
    predictions = new PredictionService(db, hub);
    const chat = new ChatService(db, hub, null);
    const ask = new AskService(db, null);
    const summaries = new SummaryService(db, hub, null);
    simulator = new MatchSimulator(db, 'demo', 2500, 0);

    app = createApp({
      db,
      jwtSecret: JWT_SECRET,
      simulator,
      predictions,
      chat,
      ask,
      summaries,
      authRateLimitMax: 100,
    });

    const fanRes = await request(app).post('/api/auth/signup').send({
      email: 'fan@p2.local',
      password: 'Password123!',
      name: 'Riya',
    });
    fanToken = fanRes.body.token;

    const adminRes = await request(app).post('/api/auth/login').send({
      email: 'admin@p2.local',
      password: 'AdminPass123!',
    });
    adminToken = adminRes.body.token;
  });

  afterAll(async () => {
    simulator.stop();
    await hub.close();
    await db.close();
  });

  it('accepts valid prediction, rejects duplicate with 409, and rejects invalid bucket with 400', async () => {
    const bad = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 1, bucket: '99+' });
    expect(bad.status).toBe(400);

    const ok = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(ok.status).toBe(201);

    const dup = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 1, bucket: '0-5' });
    expect(dup.status).toBe(409);
  });

  it('locks over 1 the instant its first ball is bowled and scores idempotently', async () => {
    await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'step' });

    // A second fan trying to predict Over 1 now MUST receive 409 locked.
    const f2 = await request(app).post('/api/auth/signup').send({
      email: 'fan2@p2.local',
      password: 'Password123!',
      name: 'Kabir',
    });
    const lockedRes = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${f2.body.token}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(lockedRes.status).toBe(409);

    // Score over 1 twice and verify points never double.
    const firstScore = await predictions.scoreOver('demo', 1, 1, 1);
    const secondScore = await predictions.scoreOver('demo', 1, 1, 1);
    expect(firstScore.entries[0]?.points).toBe(secondScore.entries[0]?.points);
    expect(Object.keys(secondScore.deltas).length).toBe(0);
  });

  it('chat requires auth, blocks moderated text with 422, strips HTML, and rate-limits at 429', async () => {
    const noAuth = await request(app).post('/api/matches/demo/chat').send({ text: 'Hello' });
    expect(noAuth.status).toBe(401);

    const modBlocked = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'Check this free crypto scam link now' });
    expect(modBlocked.status).toBe(422);
    expect(modBlocked.body).toHaveProperty('error');

    // Note: moderated attempt consumed slot 1 of sliding window (or wait — it runs BEFORE moderation!).
    // Post valid messages with HTML stripped until rate-limited.
    let saw429 = false;
    let sawRetryAfter = false;
    for (let i = 0; i < 6; i++) {
      const r = await request(app)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${fanToken}`)
        .send({ text: `<b>Shot ${i}!</b>` });
      if (r.status === 201) {
        expect(r.body.message.text).not.toContain('<b>');
      } else if (r.status === 429) {
        saw429 = true;
        sawRetryAfter = Boolean(r.headers['retry-after']);
      }
    }
    expect(saw429).toBe(true);
    expect(sawRetryAfter).toBe(true);
  });

  it('POST /api/matches/demo/ask returns grounded answer', async () => {
    const res = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'What is the current score?' });
    expect(res.status).toBe(200);
    expect(typeof res.body.answer).toBe('string');
    expect(res.body.answer.length).toBeGreaterThan(5);
  });
});
