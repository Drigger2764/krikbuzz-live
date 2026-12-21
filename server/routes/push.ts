import { Router } from 'express';
import { z } from 'zod';
import type { Db } from '../db/index.js';
import { env } from '../env.js';

const subSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
  matchId: z.string().optional(),
});

/**
 * Bonus Web Push endpoint (VAPID-ready). Stores browser push subscriptions in Postgres
 * so wickets can trigger background notifications when VAPID keys are configured.
 */
export function createPushRouter(db: Db): Router {
  const router = Router();

  router.get('/config', (_req, res) => {
    res.json({
      enabled: Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY),
      publicKey: env.VAPID_PUBLIC_KEY || null,
    });
  });

  router.post('/subscribe', async (req, res) => {
    const parsed = subSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid push subscription payload' });
      return;
    }
    try {
      await db.query(
        `INSERT INTO push_subscriptions (endpoint, p256dh, auth, match_id)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (endpoint) DO UPDATE SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, match_id = EXCLUDED.match_id`,
        [parsed.data.endpoint, parsed.data.keys.p256dh, parsed.data.keys.auth, parsed.data.matchId ?? 'demo']
      );
      res.status(201).json({ subscribed: true });
    } catch (err) {
      console.error('push subscribe error:', err);
      res.status(500).json({ error: 'Failed to save subscription' });
    }
  });

  return router;
}
