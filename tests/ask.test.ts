import { describe, expect, it } from 'vitest';
import { allNumbersGrounded, AskService, classifyIntentByKeyword } from '../server/ai/ask.js';
import type { LlmClient } from '../server/ai/llm.js';
import { createDb, runMigrations } from '../server/db/index.js';
import { seedDatabase } from '../server/db/seed.js';

describe('AskService grounding and anti-hallucination', () => {
  it('detects hallucinated numbers strictly', () => {
    const facts = { name: 'Aarav Kulkarni', runs: 42, balls: 28, strikeRate: 150 };
    expect(allNumbersGrounded('Aarav Kulkarni has 42 runs from 28 balls at SR 150.', facts)).toBe(true);
    expect(allNumbersGrounded('Aarav Kulkarni has 42 runs from 28 balls and 3 sixes.', facts)).toBe(false);
    expect(allNumbersGrounded('Aarav smashed 99 runs!', facts)).toBe(false);
  });

  it('classifies intents accurately via keyword fallback', () => {
    const players = ['Aarav Kulkarni', 'Dev Sharma', 'Imran Qureshi'];
    expect(classifyIntentByKeyword('Who is the top scorer?', players).intent).toBe('top_scorer');
    expect(classifyIntentByKeyword('What is the current run rate?', players).intent).toBe('run_rate');
    expect(classifyIntentByKeyword('How many sixes so far?', players).intent).toBe('sixes');
    expect(classifyIntentByKeyword('Tell me about Aarav', players)).toEqual({
      intent: 'player_stats',
      player: 'Aarav Kulkarni',
    });
    expect(classifyIntentByKeyword('Will it rain tomorrow?', players).intent).toBe('unsupported');
  });

  it('falls back to exact template when LLM invents an ungrounded number', async () => {
    const db = await createDb();
    await runMigrations(db);
    await seedDatabase(db, 'admin@test.local', 'Password123!');

    // Insert 2 deterministic balls into demo match.
    await db.query(
      `INSERT INTO balls (match_id, seq, game, innings, over, ball_in_over, legal, batter, bowler, runs_bat, extras, wicket)
       VALUES ('demo', 1, 1, 1, 1, 1, true, 'Aarav Kulkarni', 'Imran Qureshi', 4, 0, false),
              ('demo', 2, 1, 1, 1, 2, true, 'Aarav Kulkarni', 'Imran Qureshi', 6, 0, false)`
    );

    const hallucinatingLlm: LlmClient = {
      provider: 'gemini',
      isConfigured: () => true,
      generateText: async (prompt) => {
        if (prompt.includes('Map this cricket question')) {
          return prompt.toLowerCase().includes('weather') ? '{"intent":"unsupported"}' : '{"intent":"top_scorer"}';
        }
        // Deliberately hallucinate 77 runs instead of 10.
        return 'Aarav Kulkarni leads with an amazing 77 runs off 2 balls!';
      },
    };

    const ask = new AskService(db, hallucinatingLlm);
    const res = await ask.answer('demo', 'Who is the top scorer?');
    expect(res.status).toBe(200);
    expect(res.body.groundedFallback).toBe(true);
    expect(String(res.body.answer)).toContain('10 runs');
    expect(String(res.body.answer)).not.toContain('77');

    // Unsupported question returns polite refusal listing valid topics.
    const refRes = await ask.answer('demo', 'What is the weather in Mumbai tomorrow?');
    expect(refRes.body.intent).toBe('unsupported');
    expect(String(refRes.body.answer).toLowerCase()).toContain('top scorer');

    await db.close();
  });
});
