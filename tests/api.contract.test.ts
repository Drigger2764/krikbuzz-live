import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.js';
import { MatchSimulator } from '../server/cricket/simulator.js';
import { createDb, runMigrations, type Db } from '../server/db/index.js';
import { seedDatabase } from '../server/db/seed.js';

describe('Phase 1 API contract tests', () => {
  let db: Db;
  let app: ReturnType<typeof createApp>;
  let simulator: MatchSimulator;
  let fanToken = '';
  let adminToken = '';

  const JWT_SECRET = 'test-contract-jwt-secret';
  const ADMIN_EMAIL = 'admin@test.local';
  const ADMIN_PASSWORD = 'StrongAdminPassword1!';

  beforeAll(async () => {
    db = await createDb();
    await runMigrations(db);
    await seedDatabase(db, ADMIN_EMAIL, ADMIN_PASSWORD);
    simulator = new MatchSimulator(db, 'demo', 2500, 0);
    app = createApp({ db, jwtSecret: JWT_SECRET, simulator, authRateLimitMax: 100 });
  });

  afterAll(async () => {
    simulator.stop();
    await db.close();
  });

  it('GET /api/health returns {"status":"ok"}', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('POST /api/auth/signup always creates fan even if role:admin is passed', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      email: 'fan@test.local',
      password: 'Password123!',
      name: 'Priya',
      role: 'admin',
    });
    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.role).toBe('fan');
    expect(res.body.user.password_hash).toBeUndefined();
    fanToken = res.body.token;
  });

  it('POST /api/auth/signup returns 409 on duplicate email', async () => {
    const res = await request(app).post('/api/auth/signup').send({
      email: 'fan@test.local',
      password: 'Password123!',
      name: 'Priya Two',
    });
    expect(res.status).toBe(409);
    expect(res.body).toHaveProperty('error');
  });

  it('POST /api/auth/login succeeds for seeded admin', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: ADMIN_EMAIL,
      password: ADMIN_PASSWORD,
    });
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('admin');
    adminToken = res.body.token;
  });

  it('POST /api/matches/demo/simulate enforces 401 and 403', async () => {
    const noAuth = await request(app).post('/api/matches/demo/simulate').send({ action: 'step' });
    expect(noAuth.status).toBe(401);
    expect(noAuth.body).toHaveProperty('error');

    const fanAuth = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ action: 'step' });
    expect(fanAuth.status).toBe(403);
    expect(fanAuth.body).toHaveProperty('error');
  });

  it('admin can step simulator and /balls?since returns strictly ascending integer seqs', async () => {
    for (let i = 0; i < 4; i++) {
      const stepRes = await request(app)
        .post('/api/matches/demo/simulate')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ action: 'step' });
      expect(stepRes.status).toBe(200);
      expect(typeof stepRes.body.ball.seq).toBe('number');
    }

    const allRes = await request(app).get('/api/matches/demo/balls?since=0');
    expect(allRes.status).toBe(200);
    expect(allRes.body.balls.length).toBe(4);
    expect(allRes.body.balls.map((b: { seq: number }) => b.seq)).toEqual([1, 2, 3, 4]);

    const sinceRes = await request(app).get('/api/matches/demo/balls?since=2');
    expect(sinceRes.status).toBe(200);
    expect(sinceRes.body.balls.map((b: { seq: number }) => b.seq)).toEqual([3, 4]);
  });

  it('GET /api/matches returns demo + upcoming + completed matches', async () => {
    const res = await request(app).get('/api/matches');
    expect(res.status).toBe(200);
    expect(res.body.matches.length).toBe(3);
    const ids = res.body.matches.map((m: { id: string }) => m.id);
    expect(ids).toContain('demo');
    expect(ids).toContain('upcoming-01');
    expect(ids).toContain('completed-01');
  });
});
