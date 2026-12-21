import http from 'node:http';
import { createApp } from './app.js';
import { MatchSimulator } from './cricket/simulator.js';
import { getBallsSince } from './db/ballRepo.js';
import { createDb, runMigrations } from './db/index.js';
import { seedDatabase } from './db/seed.js';
import { env } from './env.js';
import { createPubSub } from './hub/pubsub.js';
import { WsHub } from './hub/wsHub.js';

async function main() {
  const db = await createDb(env.DATABASE_URL, env.DATABASE_URL ? undefined : '.pglite');
  await runMigrations(db);
  await seedDatabase(db, env.ADMIN_EMAIL, env.ADMIN_PASSWORD);

  const pubsub = await createPubSub(env.REDIS_URL);
  const hub = new WsHub({
    pubsub,
    fetchMissedBalls: (matchId, sinceSeq) => getBallsSince(db, matchId, sinceSeq),
    jwtSecret: env.JWT_SECRET,
  });

  const simulator = new MatchSimulator(db, 'demo', env.SIM_TICK_MS, env.SIM_INTER_GAME_MS, {
    onBallInserted: async (matchId, ball) => {
      // Publish ball immediately — never block realtime delivery on commentary/AI.
      await hub.publishBall(matchId, ball);
    },
  });

  const app = createApp({
    db,
    jwtSecret: env.JWT_SECRET,
    simulator,
    getViewerCount: (matchId) => hub.getViewerCount(matchId),
  });

  const server = http.createServer(app);
  hub.attach(server);

  server.listen(env.PORT, () => {
    console.log(
      `Krikbuzz Live listening on http://localhost:${env.PORT} (db=${db.kind}, pubsub=${pubsub.kind})`
    );
    if (env.SIM_AUTOSTART) {
      simulator.start();
    }
  });

  const shutdown = async () => {
    simulator.stop();
    await hub.close();
    await pubsub.close();
    server.close();
    await db.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

main().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});
