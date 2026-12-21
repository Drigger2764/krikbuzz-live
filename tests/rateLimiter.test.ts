import { describe, expect, it } from 'vitest';
import { SlidingWindowRateLimiter } from '../server/chat/rateLimiter.js';

describe('SlidingWindowRateLimiter', () => {
  it('allows 5 messages per 10 seconds and blocks the 6th with Retry-After', () => {
    let now = 1_000_000;
    const limiter = new SlidingWindowRateLimiter(5, 10_000, () => now);

    for (let i = 0; i < 5; i++) {
      expect(limiter.consume('u1').allowed).toBe(true);
      now += 500;
    }

    const blocked = limiter.consume('u1');
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(7);
    expect(blocked.retryAfterSeconds).toBeLessThanOrEqual(8);

    // Different user has independent quota.
    expect(limiter.consume('u2').allowed).toBe(true);

    // After oldest timestamp rolls past the 10s window, 1 slot reopens.
    now = 1_010_001;
    expect(limiter.consume('u1').allowed).toBe(true);
    expect(limiter.consume('u1').allowed).toBe(false);
  });
});
