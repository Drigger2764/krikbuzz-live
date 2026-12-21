import http from 'node:http';
import { AskService } from './ai/ask.js';
import { CommentaryService } from './ai/commentary.js';
import { createLlmClient } from './ai/llm.js';
import { SummaryService } from './ai/summary.js';
import { createApp } from './app.js';
import { ChatService } from './chat/service.js';
import { computeScore, TOTAL_OVERS } from './cricket/scoring.js';
import { MatchSimulator } from './cricket/simulator.js';
import { MATCH_SQUADS } from './cricket/teams.js';
import { getBallsForGame, getBallsSince } from './db/ballRepo.js';
import { createDb, runMigrations } from './db/index.js';
import { seedDatabase } from './db/seed.js';
import { env } from './env.js';
import { createPubSub } from './hub/pubsub.js';
import { WsHub } from './hub/wsHub.js';
import { PredictionService } from './predictions/service.js';
import { createPushRouter } from './routes/push.js';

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

  const llm = createLlmClient(env);
  const predictions = new PredictionService(db, hub);
  const chat = new ChatService(db, hub, llm);
  const commentary = new CommentaryService(db, hub, llm);
  const ask = new AskService(db, llm);
  const summaries = new SummaryService(db, hub, llm);

  const simulator = new MatchSimulator(db, 'demo', env.SIM_TICK_MS, env.SIM_INTER_GAME_MS, {
    onGameStarted: async (matchId, game) => {
      await hub.publish(matchId, {
        type: 'prediction_open',
        matchId,
        game,
        innings: 1,
        over: 1,
      });
    },
    onBallInserted: async (
      matchId,
      ball,
      isFirstBallOfOver,
      overCompleted,
      inningsCompleted,
      gameCompleted
    ) => {
      // 1. Broadcast ball IMMEDIATELY before any AI or DB side effects.
      await hub.publishBall(matchId, ball);

      // 2. Lock predictions server-side as soon as the over's first ball arrives.
      if (isFirstBallOfOver) {
        void hub.publish(matchId, {
          type: 'prediction_locked',
          matchId,
          game: ball.game,
          innings: ball.innings,
          over: ball.over,
        });
      }

      // 3. Score completed over idempotently and announce the next open prediction over.
      if (overCompleted || inningsCompleted) {
        void predictions
          .scoreOver(matchId, ball.game, ball.innings, ball.over)
          .catch((err) => console.error('scoreOver error:', err));

        if (!inningsCompleted && ball.over < TOTAL_OVERS) {
          void hub.publish(matchId, {
            type: 'prediction_open',
            matchId,
            game: ball.game,
            innings: ball.innings,
            over: ball.over + 1,
          });
        }
      }

      // 4. Fire-and-forget commentary & innings summary using current DB snapshot.
      void (async () => {
        const gameBalls = await getBallsForGame(db, matchId, ball.game);
        const squads = MATCH_SQUADS.demo;
        const snap = computeScore(gameBalls, squads.teamA.name, squads.teamB.name, ball.game);
        commentary.enqueue(matchId, ball, snap);

        if (inningsCompleted) {
          const completedScore = ball.innings === 1 ? snap.innings1 : snap.innings2;
          if (completedScore) {
            void summaries
              .generateAndPublish(matchId, ball.game, completedScore)
              .catch((err) => console.error('summary error:', err));
          }
          if (ball.innings === 1 && !gameCompleted) {
            void hub.publish(matchId, {
              type: 'prediction_open',
              matchId,
              game: ball.game,
              innings: 2,
              over: 1,
            });
          }
        }
      })().catch((err) => console.error('post-ball AI hook error:', err));
    },
  });

  const app = createApp({
    db,
    jwtSecret: env.JWT_SECRET,
    simulator,
    getViewerCount: (matchId) => hub.getViewerCount(matchId),
    predictions,
    chat,
    ask,
    summaries,
    extraRouters: [{ path: '/api/push', router: createPushRouter(db) }],
  });

  const server = http.createServer(app);
  hub.attach(server);

  server.listen(env.PORT, () => {
    console.log(
      `Krikbuzz Live listening on http://localhost:${env.PORT} (db=${db.kind}, pubsub=${pubsub.kind}, llm=${llm.provider})`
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
