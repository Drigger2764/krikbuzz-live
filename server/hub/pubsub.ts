export type PubSubHandler = (payload: string) => void;

export interface PubSub {
  publish(channel: string, payload: string): Promise<void>;
  subscribe(channel: string, handler: PubSubHandler): Promise<() => Promise<void>>;
  close(): Promise<void>;
  kind: 'memory' | 'redis';
}

/**
 * Single-node in-memory pub/sub used by default.
 */
export class MemoryPubSub implements PubSub {
  readonly kind = 'memory' as const;
  private listeners = new Map<string, Set<PubSubHandler>>();

  async publish(channel: string, payload: string): Promise<void> {
    const set = this.listeners.get(channel);
    if (!set) return;
    for (const handler of set) {
      handler(payload);
    }
  }

  async subscribe(channel: string, handler: PubSubHandler): Promise<() => Promise<void>> {
    let set = this.listeners.get(channel);
    if (!set) {
      set = new Set();
      this.listeners.set(channel, set);
    }
    set.add(handler);
    return async () => {
      set?.delete(handler);
      if (set && set.size === 0) this.listeners.delete(channel);
    };
  }

  async close(): Promise<void> {
    this.listeners.clear();
  }
}

/**
 * Multi-node Redis pub/sub (G1). Activated automatically when REDIS_URL is set.
 * Keeps WS fan-out identical across multiple Node instances behind a load balancer.
 */
export class RedisPubSub implements PubSub {
  readonly kind = 'redis' as const;
  private pubClient: { connect(): Promise<unknown>; publish(c: string, m: string): Promise<unknown>; quit(): Promise<unknown>; on(e: string, cb: (err: unknown) => void): void };
  private subClient: { connect(): Promise<unknown>; subscribe(c: string, cb: (m: string) => void): Promise<unknown>; unsubscribe(c: string): Promise<unknown>; quit(): Promise<unknown>; on(e: string, cb: (err: unknown) => void): void };
  private handlers = new Map<string, Set<PubSubHandler>>();
  private ready: Promise<void>;

  constructor(redisUrl: string, createClientFn: (opts: { url: string }) => unknown) {
    const pub = createClientFn({ url: redisUrl }) as RedisPubSub['pubClient'] & { duplicate(): RedisPubSub['subClient'] };
    const sub = pub.duplicate();
    pub.on('error', (err) => console.error('Redis pub error:', err));
    sub.on('error', (err) => console.error('Redis sub error:', err));
    this.pubClient = pub;
    this.subClient = sub;
    this.ready = Promise.all([pub.connect(), sub.connect()]).then(() => undefined);
  }

  async publish(channel: string, payload: string): Promise<void> {
    await this.ready;
    await this.pubClient.publish(channel, payload);
  }

  async subscribe(channel: string, handler: PubSubHandler): Promise<() => Promise<void>> {
    await this.ready;
    let set = this.handlers.get(channel);
    const first = !set;
    if (!set) {
      set = new Set();
      this.handlers.set(channel, set);
    }
    set.add(handler);

    if (first) {
      await this.subClient.subscribe(channel, (message: string) => {
        const list = this.handlers.get(channel);
        if (!list) return;
        for (const fn of list) fn(message);
      });
    }

    return async () => {
      const list = this.handlers.get(channel);
      list?.delete(handler);
      if (list && list.size === 0) {
        this.handlers.delete(channel);
        await this.subClient.unsubscribe(channel);
      }
    };
  }

  async close(): Promise<void> {
    await Promise.allSettled([this.pubClient.quit(), this.subClient.quit()]);
    this.handlers.clear();
  }
}

export async function createPubSub(redisUrl?: string): Promise<PubSub> {
  if (redisUrl && redisUrl.trim().length > 0) {
    try {
      const { createClient } = await import('redis');
      return new RedisPubSub(redisUrl, createClient);
    } catch (err) {
      console.warn('Falling back to MemoryPubSub because Redis init failed:', err);
    }
  }
  return new MemoryPubSub();
}
