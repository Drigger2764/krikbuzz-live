import { Router } from 'express';
import type { Db } from '../db/index.js';

export function createStatsRouter(db: Db) {
  const router = Router();

  /**
   * GET /api/stats
   * Aggregates only - no personal data.
   * Used by the UI's live "fans joined" counter.
   */
  router.get('/', async (_req, res) => {
    try {
      // Fans watching (active balls in simulator)
      const [fansResult] = await db.query(`
        SELECT COUNT(*) as count FROM balls WHERE match_id = 'demo'
      `);
      const fans = fansResult.count || 0;

      // Signups (total users)
      const [usersResult] = await db.query(`
        SELECT COUNT(*) as count FROM users
      `);
      const fansJoined = usersResult.count || 0;

      // Predictions count
      const [predictionsResult] = await db.query(`
        SELECT COUNT(*) as count FROM predictions WHERE match_id = 'demo'
      `);
      const predictionsToday = predictionsResult.count || 0;

      // Chat messages count
      const [messagesResult] = await db.query(`
        SELECT COUNT(*) as count FROM chat_messages WHERE match_id = 'demo'
      `);
      const messagesToday = messagesResult.count || 0;

      res.json({
        fans,
        online: fans,
        messagesToday,
        predictionsToday,
        fansJoined,
      });
    } catch (err) {
      console.error('stats error:', err);
      res.status(500).json({ error: 'Could not fetch stats' });
    }
  });

  return router;
}