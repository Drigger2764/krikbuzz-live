import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../env.js';
import type { PublicUser, UserRole } from '../types.js';

const SALT_ROUNDS = 10;

export interface JwtPayload {
  sub: number;
  email: string;
  name: string;
  role: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      user?: PublicUser;
    }
  }
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, SALT_ROUNDS);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export function signToken(user: PublicUser, secret = env.JWT_SECRET): string {
  const payload: JwtPayload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };
  return jwt.sign(payload, secret, { expiresIn: '7d' });
}

export function verifyToken(token: string, secret = env.JWT_SECRET): PublicUser | null {
  try {
    const decoded = jwt.verify(token, secret) as unknown as JwtPayload;
    if (!decoded || typeof decoded.sub !== 'number') return null;
    return {
      id: decoded.sub,
      email: decoded.email,
      name: decoded.name,
      role: decoded.role,
    };
  } catch {
    return null;
  }
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length > 0 ? token : null;
}

export function createAuthMiddleware(secret = env.JWT_SECRET) {
  const requireAuth = (req: Request, res: Response, next: NextFunction): void => {
    const token = extractBearer(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const user = verifyToken(token, secret);
    if (!user) {
      res.status(401).json({ error: 'Invalid or expired token' });
      return;
    }
    req.user = user;
    next();
  };

  const requireAdmin = (req: Request, res: Response, next: NextFunction): void => {
    requireAuth(req, res, () => {
      if (req.user?.role !== 'admin') {
        res.status(403).json({ error: 'Admin access required' });
        return;
      }
      next();
    });
  };

  const optionalAuth = (req: Request, _res: Response, next: NextFunction): void => {
    const token = extractBearer(req);
    if (token) {
      const user = verifyToken(token, secret);
      if (user) req.user = user;
    }
    next();
  };

  return { requireAuth, requireAdmin, optionalAuth };
}

/**
 * Simple in-memory fixed/sliding rate limiter for auth endpoints to slow brute force.
 */
export function createIpRateLimiter(maxRequests: number, windowMs: number) {
  const hits = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const key = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= maxRequests) {
      const retryAfter = Math.max(1, Math.ceil((windowMs - (now - recent[0])) / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      res.status(429).json({ error: `Too many auth attempts. Retry in ${retryAfter}s.` });
      return;
    }
    recent.push(now);
    hits.set(key, recent);
    next();
  };
}
