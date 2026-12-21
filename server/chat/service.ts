import type { LlmClient } from '../ai/llm.js';
import type { Db } from '../db/index.js';
import type { WsHub } from '../hub/wsHub.js';
import type { ChatMessageRecord, PublicUser } from '../types.js';
import { CHAT_MAX_LENGTH, moderateMessage, sanitizeChatText } from './moderation.js';
import { SlidingWindowRateLimiter } from './rateLimiter.js';

export class ChatService {
  constructor(
    private readonly db: Db,
    private readonly hub: WsHub,
    private readonly llm: LlmClient | null,
    private readonly rateLimiter = new SlidingWindowRateLimiter(5, 10_000)
  ) {}

  async list(matchId: string, limit = 60): Promise<ChatMessageRecord[]> {
    const res = await this.db.query<ChatMessageRecord>(
      `SELECT id, match_id, user_id, user_name, text, created_at
       FROM chat_messages
       WHERE match_id = $1
       ORDER BY id DESC
       LIMIT $2`,
      [matchId, limit]
    );
    return res.rows
      .map((r) => ({
        id: Number(r.id),
        match_id: r.match_id,
        user_id: Number(r.user_id),
        user_name: r.user_name,
        text: r.text,
        created_at: new Date(r.created_at).toISOString(),
      }))
      .reverse();
  }

  async post(
    matchId: string,
    user: PublicUser,
    rawText: string
  ): Promise<{ status: number; body: Record<string, unknown>; headers?: Record<string, string> }> {
    const clean = sanitizeChatText(rawText);
    if (clean.length === 0) {
      return { status: 400, body: { error: 'Message cannot be empty' } };
    }
    if (clean.length > CHAT_MAX_LENGTH) {
      return { status: 400, body: { error: `Message exceeds ${CHAT_MAX_LENGTH} characters` } };
    }

    const limit = this.rateLimiter.consume(`${matchId}:${user.id}`);
    if (!limit.allowed) {
      return {
        status: 429,
        headers: { 'Retry-After': String(limit.retryAfterSeconds) },
        body: {
          error: `Rate limit reached (5 messages per 10s). Wait ${limit.retryAfterSeconds}s.`,
          retryAfter: limit.retryAfterSeconds,
        },
      };
    }

    // Moderation runs BEFORE saving or broadcasting.
    const mod = await moderateMessage(clean, this.llm);
    if (!mod.allowed) {
      return {
        status: 422,
        body: { error: mod.reason || 'Message blocked by moderation policy' },
      };
    }

    const insert = await this.db.query<ChatMessageRecord>(
      `INSERT INTO chat_messages (match_id, user_id, user_name, text)
       VALUES ($1, $2, $3, $4)
       RETURNING id, match_id, user_id, user_name, text, created_at`,
      [matchId, user.id, user.name, clean]
    );
    const r = insert.rows[0];
    const message: ChatMessageRecord = {
      id: Number(r.id),
      match_id: r.match_id,
      user_id: Number(r.user_id),
      user_name: r.user_name,
      text: r.text,
      created_at: new Date(r.created_at).toISOString(),
    };

    await this.hub.publish(matchId, { type: 'chat', matchId, message });
    return { status: 201, body: { message } };
  }
}
