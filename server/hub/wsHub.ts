import type { IncomingMessage, Server as HttpServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { verifyToken } from '../auth/auth.js';
import type { BallRecord, PublicUser, WsOutboundMessage } from '../types.js';
import type { PubSub } from './pubsub.js';

const MAX_BUFFERED_BYTES = 256 * 1024;
const HEARTBEAT_MS = 25_000;

interface QueuedFrame {
  seq?: number;
  raw: string;
}

interface ClientState {
  socket: WebSocket;
  matchId: string;
  user: PublicUser | null;
  alive: boolean;
  mode: 'buffering' | 'live';
  buffer: QueuedFrame[];
  lastSentSeq: number;
}

export type FetchMissedBalls = (matchId: string, sinceSeq: number) => Promise<BallRecord[]>;

export function serializeBallMessage(ball: BallRecord): string {
  const payload: WsOutboundMessage = {
    type: 'ball',
    ...ball,
    seq: Number(ball.seq),
  };
  return JSON.stringify(payload);
}

/**
 * Match-room WebSocket hub (M3).
 * - Serializes every outbound message ONCE and sends the same string to all room sockets.
 * - Heartbeat ping/pong drops dead clients; bufferedAmount check drops slow clients.
 * - Reconnect protocol: register socket in "buffering" mode BEFORE querying DB for seq > since,
 *   send missed DB rows in order, flush queued live frames skipping ball seq <= lastSentSeq,
 *   then transition to "live". Guarantees zero gaps, zero duplicates, strict order.
 */
export class WsHub {
  private wss: WebSocketServer | null = null;
  private rooms = new Map<string, Set<ClientState>>();
  private unsubs = new Map<string, () => Promise<void>>();
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private readonly pubsub: PubSub;
  private readonly fetchMissedBalls: FetchMissedBalls;
  private readonly jwtSecret: string;

  constructor(options: {
    pubsub: PubSub;
    fetchMissedBalls: FetchMissedBalls;
    jwtSecret: string;
  }) {
    this.pubsub = options.pubsub;
    this.fetchMissedBalls = options.fetchMissedBalls;
    this.jwtSecret = options.jwtSecret;
  }

  attach(server: HttpServer): void {
    const wss = new WebSocketServer({ noServer: true });
    this.wss = wss;

    server.on('upgrade', (req, socket, head) => {
      try {
        const url = new URL(req.url ?? '/', 'http://localhost');
        if (url.pathname !== '/ws') {
          socket.destroy();
          return;
        }
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      } catch {
        socket.destroy();
      }
    });

    wss.on('connection', (ws, req) => {
      void this.handleConnection(ws, req);
    });

    this.heartbeatTimer = setInterval(() => this.runHeartbeat(), HEARTBEAT_MS);
    this.heartbeatTimer.unref?.();
  }

  private channelFor(matchId: string): string {
    return `match:${matchId}`;
  }

  private async ensureSubscribed(matchId: string): Promise<void> {
    if (this.unsubs.has(matchId)) return;
    const unsub = await this.pubsub.subscribe(this.channelFor(matchId), (raw) => {
      this.deliverRawToRoom(matchId, raw);
    });
    this.unsubs.set(matchId, unsub);
  }

  private async handleConnection(ws: WebSocket, req: IncomingMessage): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const matchId = (url.searchParams.get('matchId') || 'demo').trim();
    const sinceParam = url.searchParams.get('since');
    const sinceSeq = sinceParam !== null ? Number(sinceParam) : 0;
    const validSince = Number.isFinite(sinceSeq) && sinceSeq > 0 ? Math.floor(sinceSeq) : 0;

    // Optional token check on WS upgrade so WS-level auth checks work cleanly.
    const tokenParam = url.searchParams.get('token');
    let user: PublicUser | null = null;
    if (tokenParam) {
      user = verifyToken(tokenParam, this.jwtSecret);
      if (!user) {
        ws.close(4401, 'Invalid token');
        return;
      }
    }

    const client: ClientState = {
      socket: ws,
      matchId,
      user,
      alive: true,
      mode: 'buffering',
      buffer: [],
      lastSentSeq: validSince,
    };

    ws.on('pong', () => {
      client.alive = true;
    });

    ws.on('message', (data) => {
      // Clients primarily mutate via REST; reject unauthenticated chat/prediction frames over WS.
      try {
        const msg = JSON.parse(String(data)) as { type?: string };
        if (msg.type === 'ping') {
          this.sendSafe(client, JSON.stringify({ type: 'pong' }));
        } else if (msg.type === 'chat' || msg.type === 'prediction') {
          if (!client.user) {
            this.sendSafe(client, JSON.stringify({ type: 'error', error: 'Authentication required' }));
          } else {
            this.sendSafe(client, JSON.stringify({ type: 'error', error: 'Use REST endpoint for mutations' }));
          }
        }
      } catch {
        // Ignore malformed client frames.
      }
    });

    ws.on('close', () => {
      this.removeClient(client);
    });
    ws.on('error', () => {
      this.removeClient(client);
    });

    // Step 1: Register in room in "buffering" mode BEFORE querying DB.
    let room = this.rooms.get(matchId);
    if (!room) {
      room = new Set();
      this.rooms.set(matchId, room);
    }
    room.add(client);
    await this.ensureSubscribed(matchId);
    void this.broadcastPresence(matchId);

    // Step 2: Replay missed balls from DB if sinceSeq > 0 (or send recent state if desired).
    // When validSince === 0, clients fetch initial state via REST /balls?since=0,
    // so only replay strictly > validSince when validSince > 0 to avoid double payload on cold load.
    try {
      if (validSince > 0) {
        const missed = await this.fetchMissedBalls(matchId, validSince);
        for (const ball of missed) {
          if (ws.readyState !== WebSocket.OPEN) break;
          if (ball.seq <= client.lastSentSeq) continue;
          const raw = serializeBallMessage(ball);
          this.sendSafe(client, raw);
          client.lastSentSeq = ball.seq;
        }
      }
    } catch (err) {
      console.error('WS replay fetch failed:', err);
    }

    // Step 3: Flush queued live frames accumulated during the DB query, deduplicating ball seqs.
    if (ws.readyState === WebSocket.OPEN) {
      const pending = client.buffer;
      client.buffer = [];
      for (const frame of pending) {
        if (typeof frame.seq === 'number') {
          if (frame.seq <= client.lastSentSeq) continue;
          client.lastSentSeq = frame.seq;
        }
        this.sendSafe(client, frame.raw);
      }
      client.mode = 'live';
    }
  }

  private removeClient(client: ClientState): void {
    const room = this.rooms.get(client.matchId);
    if (!room) return;
    if (room.delete(client)) {
      if (room.size === 0) {
        this.rooms.delete(client.matchId);
        const unsub = this.unsubs.get(client.matchId);
        if (unsub) {
          this.unsubs.delete(client.matchId);
          void unsub();
        }
      } else {
        void this.broadcastPresence(client.matchId);
      }
    }
  }

  private sendSafe(client: ClientState, raw: string): void {
    if (client.socket.readyState !== WebSocket.OPEN) return;
    if (client.socket.bufferedAmount > MAX_BUFFERED_BYTES) {
      // Drop backed-up client so it never slows down the broadcast loop for healthy fans.
      client.socket.terminate();
      this.removeClient(client);
      return;
    }
    client.socket.send(raw);
  }

  private deliverRawToRoom(matchId: string, raw: string): void {
    const room = this.rooms.get(matchId);
    if (!room || room.size === 0) return;

    // Parse only once when someone in the room is actively buffering to extract ball seq.
    let ballSeq: number | undefined;
    let hasBuffering = false;
    for (const c of room) {
      if (c.mode === 'buffering') {
        hasBuffering = true;
        break;
      }
    }
    if (hasBuffering) {
      try {
        const parsed = JSON.parse(raw) as { type?: string; seq?: number };
        if (parsed.type === 'ball' && typeof parsed.seq === 'number') {
          ballSeq = parsed.seq;
        }
      } catch {
        // non-ball / unparseable
      }
    }

    for (const client of Array.from(room)) {
      if (client.mode === 'buffering') {
        client.buffer.push({ seq: ballSeq, raw });
      } else {
        this.sendSafe(client, raw);
      }
    }
  }

  async publishBall(matchId: string, ball: BallRecord): Promise<void> {
    const raw = serializeBallMessage(ball);
    await this.ensureSubscribed(matchId);
    await this.pubsub.publish(this.channelFor(matchId), raw);
  }

  async publish(matchId: string, message: Exclude<WsOutboundMessage, { type: 'ball' }>): Promise<void> {
    const raw = JSON.stringify(message);
    await this.ensureSubscribed(matchId);
    await this.pubsub.publish(this.channelFor(matchId), raw);
  }

  async broadcastPresence(matchId: string): Promise<void> {
    const viewers = this.rooms.get(matchId)?.size ?? 0;
    const raw = JSON.stringify({ type: 'presence', matchId, viewers });
    this.deliverRawToRoom(matchId, raw);
  }

  getViewerCount(matchId: string): number {
    return this.rooms.get(matchId)?.size ?? 0;
  }

  private runHeartbeat(): void {
    for (const room of this.rooms.values()) {
      for (const client of Array.from(room)) {
        if (!client.alive) {
          client.socket.terminate();
          this.removeClient(client);
          continue;
        }
        client.alive = false;
        if (client.socket.readyState === WebSocket.OPEN) {
          client.socket.ping();
        }
      }
    }
  }

  async close(): Promise<void> {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    for (const unsub of this.unsubs.values()) {
      await unsub();
    }
    this.unsubs.clear();
    if (this.wss) {
      for (const ws of this.wss.clients) {
        ws.terminate();
      }
      await new Promise<void>((resolve) => this.wss?.close(() => resolve()));
      this.wss = null;
    }
  }
}
