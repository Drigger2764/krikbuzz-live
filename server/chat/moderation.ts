import type { LlmClient } from '../ai/llm.js';

export const CHAT_MAX_LENGTH = 300;

/**
 * Strip HTML tags and collapse unsafe control characters before validation/storage.
 */
export function sanitizeChatText(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Fast deterministic first-pass blocklist (also acts as fallback when LLM is down).
const BLOCKED_PATTERNS: Array<{ regex: RegExp; reason: string }> = [
  { regex: /\b(match\s*fix(?:ing|ed)?|bookie|spot\s*fix)\b/i, reason: 'Match-fixing claims or promotion are not allowed' },
  { regex: /\b(kill yourself|kys|die idiot|go die)\b/i, reason: 'Harassment or threats are not allowed' },
  { regex: /\b(scam link|free crypto|telegram\.me|bit\.ly\/|t\.me\/)\b/i, reason: 'Spam or suspicious links are not allowed' },
  { regex: /\b(fuck|shit|asshole|bitch|bastard|slurword|idiot loser|stupid moron)\b/i, reason: 'Abusive language is not allowed' },
  { regex: /\b(hate all|subhuman)\b/i, reason: 'Hate speech is not allowed' },
];

export interface ModerationResult {
  allowed: boolean;
  reason?: string;
  source: 'local' | 'llm' | 'pass';
}

export async function moderateMessage(text: string, llm?: LlmClient | null): Promise<ModerationResult> {
  for (const rule of BLOCKED_PATTERNS) {
    if (rule.regex.test(text)) {
      return { allowed: false, reason: rule.reason, source: 'local' };
    }
  }

  // Second pass via LLM when configured; fails open ONLY to local pass (never crashes chat).
  if (llm && llm.isConfigured()) {
    const reply = await llm.generateText(
      `You are a strict live cricket chat moderator. Reply ONLY with JSON: {"allowed":true} or {"allowed":false,"reason":"short reason"}.
Block hate speech, harassment, profanity, spam links, or threats. Allow normal cricket banter like "terrible shot", "what a bowl", "crushed him", "RCB/MUM winning".
Message: ${JSON.stringify(text)}`,
      { maxTokens: 60, temperature: 0 }
    );
    if (reply) {
      try {
        const match = reply.match(/\{[\s\S]*\}/);
        if (match) {
          const parsed = JSON.parse(match[0]) as { allowed?: boolean; reason?: string };
          if (parsed.allowed === false) {
            return {
              allowed: false,
              reason: (parsed.reason || 'Message flagged by moderation').slice(0, 120),
              source: 'llm',
            };
          }
          return { allowed: true, source: 'llm' };
        }
      } catch {
        // Malformed LLM reply falls back safely to local pass result.
      }
    }
  }

  return { allowed: true, source: 'pass' };
}
