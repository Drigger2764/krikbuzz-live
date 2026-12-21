/**
 * Sliding-window per-user rate limiter (5 messages per 10s by default).
 * Isolated behind a tiny interface so a Redis sorted-set implementation drops in
 * for multi-node deployments (see ARCHITECTURE.md).
 */
export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
  remaining: number;
}

export class SlidingWindowRateLimiter {
  private buckets = new Map<string, number[]>();

  constructor(
    private readonly maxEvents = 5,
    private readonly windowMs = 10_000,
    private readonly nowFn: () => number = () => Date.now()
  ) {}

  consume(key: string): RateLimitResult {
    const now = this.nowFn();
    const cutoff = now - this.windowMs;
    const recent = (this.buckets.get(key) ?? []).filter((t) => t > cutoff);

    if (recent.length >= this.maxEvents) {
      const oldest = recent[0];
      const retryAfterMs = Math.max(1, this.windowMs - (now - oldest));
      this.buckets.set(key, recent);
      return {
        allowed: false,
        retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)),
        remaining: 0,
      };
    }

    recent.push(now);
    this.buckets.set(key, recent);
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, this.maxEvents - recent.length),
    };
  }
}
