import { Router } from 'express';
import { z } from 'zod';
import { isUniqueViolation, type Db } from '../db/index.js';
import type { UserRow } from '../types.js';
import {
  createAuthMiddleware,
  createIpRateLimiter,
  hashPassword,
  signToken,
  verifyPassword,
} from './auth.js';

const signupSchema = z.object({
  email: z.string().trim().email('Valid email is required').max(160),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  name: z.string().trim().min(1, 'Name is required').max(60),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

export function createAuthRouter(db: Db, jwtSecret: string, rateLimitMax = 30): Router {
  const router = Router();
  const authLimiter = createIpRateLimiter(rateLimitMax, 60_000);
  const { requireAuth } = createAuthMiddleware(jwtSecret);

  router.post('/signup', authLimiter, async (req, res) => {
    const parsed = signupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid signup input' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    const name = parsed.data.name.replace(/<[^>]*>/g, '').trim() || 'Fan';
    const passwordHash = await hashPassword(parsed.data.password);

    try {
      // Signup ALWAYS creates role 'fan' — never trust client-supplied roles.
      const result = await db.query<UserRow>(
        `INSERT INTO users (email, name, password_hash, role)
         VALUES ($1, $2, $3, 'fan')
         RETURNING id, email, name, role`,
        [email, name, passwordHash]
      );
      const user = result.rows[0];
      const token = signToken(user, jwtSecret);

      // Write audit log and signup event
      await db.query(
        `INSERT INTO audit_log (actor, action, meta, created_at)
         VALUES ($1, $2, $3, now())`,
        [user.id, 'signup', JSON.stringify({ email })]
      );
      await db.query(
        `INSERT INTO signup_events (user_id, created_at, ip_hash, user_agent)
         VALUES ($1, now(), $2, $3)`,
        [user.id, req.ip || 'unknown', req.get('User-Agent') || 'unknown']
      );

      res.status(201).json({ token, user });
    } catch (err) {
      if (isUniqueViolation(err)) {
        res.status(409).json({ error: 'An account with this email already exists' });
        return;
      }
      console.error('signup error:', err);
      res.status(500).json({ error: 'Could not create account' });
    }
  });

  router.post('/login', authLimiter, async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid login input' });
      return;
    }

    const email = parsed.data.email.toLowerCase();
    try {
      const result = await db.query<UserRow>(
        `SELECT id, email, name, password_hash, role FROM users WHERE email = $1`,
        [email]
      );
      const row = result.rows[0];
      if (!row || !(await verifyPassword(parsed.data.password, row.password_hash))) {
        res.status(401).json({ error: 'Invalid email or password' });
        return;
      }

      const user = { id: row.id, email: row.email, name: row.name, role: row.role };
      const token = signToken(user, jwtSecret);
      res.json({ token, user });
    } catch (err) {
      console.error('login error:', err);
      res.status(500).json({ error: 'Login failed' });
    }
  });

  router.get('/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  return router;
}