import { Router } from 'express';
import { z } from 'zod';
import { createAuthMiddleware } from '../auth/auth.js';
import { getBallsForGame, getBallsSince } from '../db/ballRepo.js';
import type { Db } from '../db/index.js';
import { computeScore } from '../cricket/scoring.js';
import type { MatchSimulator } from '../cricket/simulator.js';
import type { MatchRecord, PublicUser } from '../types.js';

export interface MatchesRouterDeps {
  db: Db;
  jwtSecret: string;
  simulator: MatchSimulator;
  getViewerCount?: (matchId: string) => number;
  // Phase 2 handlers (attached cleanly in Phase 2)
  predictions?: {
    submit: (matchId: string, user: PublicUser, body: { innings: number; over: number; bucket: string }) => Promise<{ status: number; body: Record<string, unknown> }>;
    leaderboard: (matchId: string, user?: PublicUser) => Promise<Record<string, unknown>>;
    getState: (matchId: string, user?: PublicUser) => Promise<Record<string, unknown>>;
  };
  chat?: {
    list: (matchId: string, limit?: number) => Promise<unknown[]>;
    post: (matchId: string, user: PublicUser, text: string) => Promise<{ status: number; body: Record<string, unknown>; headers?: Record<string, string> }>;
  };
  ask?: {
    answer: (matchId: string, question: string) => Promise<{ status: number; body: Record<string, unknown> }>;
  };
  summaries?: {
    listForGame: (matchId: string, game: number) => Promise<Array<{ innings: number; text: string }>>;
  };
}

const simulateSchema = z.object({
  action: z.enum(['start', 'stop', 'step']),
});

const predictionSchema = z.object({
  innings: z.coerce.number().int().min(1).max(2),
  over: z.coerce.number().int().min(1).max(20),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

const chatSchema = z.object({
  text: z.string(),
});

const askSchema = z.object({
  question: z.string().trim().min(1, 'Question is required').max(300),
});

export function createMatchesRouter(deps: MatchesRouterDeps): Router {
  const router = Router();
  const { requireAuth, requireAdmin, optionalAuth } = createAuthMiddleware(deps.jwtSecret);

  const ensureMatch = async (matchId: string): Promise<MatchRecord | null> => {
    const res = await deps.db.query<MatchRecord>(
      `SELECT id, team_a, team_b, status, current_game FROM matches WHERE id = $1`,
      [matchId]
    );
    return res.rows[0] ?? null;
  };

  router.get('/', async (_req, res) => {
    try {
      const result = await deps.db.query<MatchRecord>(
        `SELECT id, team_a, team_b, status, current_game FROM matches ORDER BY
         CASE status WHEN 'live' THEN 0 WHEN 'upcoming' THEN 1 ELSE 2 END, id ASC`
      );
      const matches = await Promise.all(
        result.rows.map(async (m) => {
          const gameBalls = await getBallsForGame(deps.db, m.id, Number(m.current_game));
          const snapshot = computeScore(gameBalls, m.team_a, m.team_b, Number(m.current_game));
          return {
            ...m,
            current_game: Number(m.current_game),
            viewers: deps.getViewerCount ? deps.getViewerCount(m.id) : 0,
            score: {
              innings: snapshot.currentInnings,
              battingTeam: snapshot.active.battingTeam,
              runs: snapshot.active.runs,
              wickets: snapshot.active.wickets,
              overs: snapshot.active.overs,
              runRate: snapshot.active.runRate,
              statusText: snapshot.statusText,
              resultText: snapshot.resultText,
            },
          };
        })
      );
      res.json({ matches });
    } catch (err) {
      console.error('GET /api/matches error:', err);
      res.status(500).json({ error: 'Failed to load matches' });
    }
  });

  router.get('/:id', async (req, res) => {
    try {
      const match = await ensureMatch(req.params.id);
      if (!match) {
        res.status(404).json({ error: 'Match not found' });
        return;
      }
      const gameBalls = await getBallsForGame(deps.db, match.id, Number(match.current_game));
      const snapshot = computeScore(gameBalls, match.team_a, match.team_b, Number(match.current_game));
      const summaries = deps.summaries
        ? await deps.summaries.listForGame(match.id, Number(match.current_game))
        : [];
      res.json({
        match: { ...match, current_game: Number(match.current_game) },
        snapshot,
        summaries,
        simRunning: match.id === 'demo' ? deps.simulator.isRunning() : false,
        viewers: deps.getViewerCount ? deps.getViewerCount(match.id) : 0,
      });
    } catch (err) {
      console.error('GET /api/matches/:id error:', err);
      res.status(500).json({ error: 'Failed to load match' });
    }
  });

  router.get('/:id/balls', async (req, res) => {
    try {
      const match = await ensureMatch(req.params.id);
      if (!match) {
        res.status(404).json({ error: 'Match not found' });
        return;
      }
      const rawSince = req.query.since;
      const since = rawSince !== undefined ? Number(rawSince) : 0;
      if (!Number.isFinite(since) || since < 0) {
        res.status(400).json({ error: 'Query parameter "since" must be a non-negative integer' });
        return;
      }
      const balls = await getBallsSince(deps.db, match.id, Math.floor(since));
      res.json({ balls });
    } catch (err) {
      console.error('GET /api/matches/:id/balls error:', err);
      res.status(500).json({ error: 'Failed to fetch balls' });
    }
  });

  router.post('/:id/simulate', requireAdmin, async (req, res) => {
    const match = await ensureMatch(req.params.id);
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    if (match.id !== 'demo') {
      res.status(400).json({ error: 'Simulator only controls the live demo match' });
      return;
    }
    const parsed = simulateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Action must be "start", "stop", or "step"' });
      return;
    }

    try {
      if (parsed.data.action === 'start') {
        deps.simulator.start();
        res.json({ action: 'start', running: true });
      } else if (parsed.data.action === 'stop') {
        deps.simulator.stop();
        res.json({ action: 'stop', running: false });
      } else {
        const ball = await deps.simulator.step();
        res.json({ action: 'step', running: deps.simulator.isRunning(), ball });
      }
    } catch (err) {
      console.error('POST /simulate error:', err);
      res.status(500).json({ error: 'Simulator command failed' });
    }
  });

  // --- Phase 2 routes (gracefully return 501 only if service not wired) ---
  router.get('/:id/predictions', optionalAuth, async (req, res) => {
    const match = await ensureMatch(req.params.id);
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    if (!deps.predictions) {
      res.status(501).json({ error: 'Predictions not enabled' });
      return;
    }
    try {
      const state = await deps.predictions.getState(match.id, req.user);
      res.json(state);
    } catch (err) {
      console.error('GET /predictions error:', err);
      res.status(500).json({ error: 'Failed to load predictions' });
    }
  });

  router.post('/:id/predictions', requireAuth, async (req, res) => {
    const match = await ensureMatch(req.params.id);
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    if (!deps.predictions) {
      res.status(501).json({ error: 'Predictions not enabled' });
      return;
    }
    const parsed = predictionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid prediction' });
      return;
    }
    try {
      const result = await deps.predictions.submit(match.id, req.user!, parsed.data);
      res.status(result.status).json(result.body);
    } catch (err) {
      console.error('POST /predictions error:', err);
      res.status(500).json({ error: 'Failed to submit prediction' });
    }
  });

  router.get('/:id/leaderboard', optionalAuth, async (req, res) => {
    const match = await ensureMatch(req.params.id);
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    if (!deps.predictions) {
      res.json({ leaderboard: [] });
      return;
    }
    try {
      const data = await deps.predictions.leaderboard(match.id, req.user);
      res.json(data);
    } catch (err) {
      console.error('GET /leaderboard error:', err);
      res.status(500).json({ error: 'Failed to load leaderboard' });
    }
  });

  router.get('/:id/chat', async (req, res) => {
    const match = await ensureMatch(req.params.id);
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    if (!deps.chat) {
      res.json({ messages: [] });
      return;
    }
    try {
      const messages = await deps.chat.list(match.id, 60);
      res.json({ messages });
    } catch (err) {
      console.error('GET /chat error:', err);
      res.status(500).json({ error: 'Failed to load chat' });
    }
  });

  router.post('/:id/chat', requireAuth, async (req, res) => {
    const match = await ensureMatch(req.params.id);
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    if (!deps.chat) {
      res.status(501).json({ error: 'Chat not enabled' });
      return;
    }
    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Message text is required' });
      return;
    }
    try {
      const result = await deps.chat.post(match.id, req.user!, parsed.data.text);
      if (result.headers) {
        for (const [k, v] of Object.entries(result.headers)) {
          res.setHeader(k, v);
        }
      }
      res.status(result.status).json(result.body);
    } catch (err) {
      console.error('POST /chat error:', err);
      res.status(500).json({ error: 'Failed to post chat message' });
    }
  });

  router.post('/:id/ask', async (req, res) => {
    const match = await ensureMatch(req.params.id);
    if (!match) {
      res.status(404).json({ error: 'Match not found' });
      return;
    }
    if (!deps.ask) {
      res.status(501).json({ error: 'Ask not enabled' });
      return;
    }
    const parsed = askSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Question is required' });
      return;
    }
    try {
      const result = await deps.ask.answer(match.id, parsed.data.question);
      res.status(result.status).json(result.body);
    } catch (err) {
      console.error('POST /ask error:', err);
      res.status(500).json({ error: 'Failed to answer question' });
    }
  });

  return router;
}
