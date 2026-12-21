import type { Env } from '../env.js';

export interface LlmGenerateOptions {
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
}

export interface LlmClient {
  provider: 'gemini' | 'groq' | 'none';
  isConfigured(): boolean;
  generateText(prompt: string, opts?: LlmGenerateOptions): Promise<string | null>;
}

const DEFAULT_TIMEOUT_MS = 4000;

/**
 * Unified LLM wrapper supporting Gemini free flash (default) and Groq (switchable by env).
 * Every call enforces a 4s timeout via AbortController and returns null on any failure
 * so callers always fall back cleanly to deterministic logic.
 */
export function createLlmClient(config: Pick<Env, 'LLM_PROVIDER' | 'GEMINI_API_KEY' | 'GEMINI_MODEL' | 'GROQ_API_KEY' | 'GROQ_MODEL'>): LlmClient {
  const useGroq = config.LLM_PROVIDER === 'groq' && config.GROQ_API_KEY.trim().length > 0;
  const useGemini = config.LLM_PROVIDER === 'gemini' && config.GEMINI_API_KEY.trim().length > 0;

  if (!useGroq && !useGemini) {
    return {
      provider: 'none',
      isConfigured: () => false,
      generateText: async () => null,
    };
  }

  if (useGroq) {
    return {
      provider: 'groq',
      isConfigured: () => true,
      async generateText(prompt, opts) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), opts?.timeoutMs ?? DEFAULT_TIMEOUT_MS);
        try {
          const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${config.GROQ_API_KEY}`,
            },
            body: JSON.stringify({
              model: config.GROQ_MODEL,
              messages: [{ role: 'user', content: prompt }],
              max_tokens: opts?.maxTokens ?? 160,
              temperature: opts?.temperature ?? 0.3,
            }),
            signal: controller.signal,
          });
          if (!res.ok) return null;
          const data = (await res.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const text = data.choices?.[0]?.message?.content?.trim();
          return text && text.length > 0 ? text : null;
        } catch {
          return null;
        } finally {
          clearTimeout(timer);
        }
      },
    };
  }

  return {
    provider: 'gemini',
    isConfigured: () => true,
    async generateText(prompt, opts) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), opts?.timeoutMs ?? DEFAULT_TIMEOUT_MS);
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(config.GEMINI_API_KEY)}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              maxOutputTokens: opts?.maxTokens ?? 160,
              temperature: opts?.temperature ?? 0.3,
            },
          }),
          signal: controller.signal,
        });
        if (!res.ok) return null;
        const data = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim();
        return text && text.length > 0 ? text : null;
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
