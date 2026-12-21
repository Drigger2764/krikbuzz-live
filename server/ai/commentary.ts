import { updateBallCommentary } from '../db/ballRepo.js';
import type { Db } from '../db/index.js';
import type { WsHub } from '../hub/wsHub.js';
import type { BallRecord, MatchScoreSnapshot } from '../types.js';
import type { LlmClient } from './llm.js';

function trimToMaxWords(text: string, maxWords = 20): string {
  const oneLine = text.replace(/[\r\n]+/g, ' ').replace(/^["']|["']$/g, '').trim();
  const words = oneLine.split(/\s+/).filter(Boolean);
  if (words.length <= maxWords) return oneLine;
  return words.slice(0, maxWords).join(' ').replace(/[.,;:!?-]+$/, '') + '.';
}

export function deterministicCommentary(ball: BallRecord, snap: MatchScoreSnapshot): string {
  const score = `${snap.active.runs}/${snap.active.wickets} (${snap.active.overs})`;
  if (ball.wicket) {
    const how = ball.wicket_type || 'out';
    return trimToMaxWords(
      `OUT! ${ball.dismissed || ball.batter} ${how} off ${ball.bowler}. Score moves to ${score}.`
    );
  }
  if (ball.extra_type === 'wide') {
    return trimToMaxWords(`Wide from ${ball.bowler}, extra run gifted. ${score}.`);
  }
  if (ball.extra_type === 'noball') {
    return trimToMaxWords(
      `No-ball by ${ball.bowler}, ${ball.runs_bat} off the bat. Free hit pressure, ${score}.`
    );
  }
  if (ball.extra_type === 'bye' || ball.extra_type === 'legbye') {
    return trimToMaxWords(`${ball.extras} ${ball.extra_type} sneaked through by ${ball.batter}. ${score}.`);
  }
  if (ball.runs_bat === 6) {
    return trimToMaxWords(`SIX! ${ball.batter} launches ${ball.bowler} deep over the rope. ${score}.`);
  }
  if (ball.runs_bat === 4) {
    return trimToMaxWords(`FOUR! ${ball.batter} punches ${ball.bowler} crisply to the fence. ${score}.`);
  }
  if (ball.runs_bat === 0) {
    return trimToMaxWords(`Dot ball. ${ball.bowler} holds a tight line to ${ball.batter}. ${score}.`);
  }
  if (ball.runs_bat === 1) {
    return trimToMaxWords(`Single rotated by ${ball.batter} off ${ball.bowler}. ${score}.`);
  }
  return trimToMaxWords(`${ball.runs_bat} runs taken by ${ball.batter} off ${ball.bowler}. ${score}.`);
}

/**
 * Bounded async commentary queue (concurrency 2).
 * Always runs AFTER the ball has been stored and broadcast over WS so AI latency
 * never delays the realtime scoreboard.
 */
export class CommentaryService {
  private queue: Array<() => Promise<void>> = [];
  private activeCount = 0;
  private readonly maxConcurrency = 2;

  constructor(
    private readonly db: Db,
    private readonly hub: WsHub,
    private readonly llm: LlmClient | null
  ) {}

  enqueue(matchId: string, ball: BallRecord, snap: MatchScoreSnapshot): void {
    // Drop oldest if queue ever backs up far under extreme bursts.
    if (this.queue.length >= 24) {
      this.queue.shift();
    }
    this.queue.push(async () => {
      const commentary = await this.generate(ball, snap);
      await updateBallCommentary(this.db, matchId, ball.seq, commentary);
      await this.hub.publish(matchId, {
        type: 'commentary',
        matchId,
        seq: ball.seq,
        game: ball.game,
        commentary,
      });
    });
    this.drain();
  }

  private drain(): void {
    while (this.activeCount < this.maxConcurrency && this.queue.length > 0) {
      const job = this.queue.shift()!;
      this.activeCount += 1;
      void job()
        .catch((err) => console.error('commentary job error:', err))
        .finally(() => {
          this.activeCount -= 1;
          this.drain();
        });
    }
  }

  async generate(ball: BallRecord, snap: MatchScoreSnapshot): Promise<string> {
    if (this.llm && this.llm.isConfigured()) {
      const prompt = `Write ONE crisp cricket commentary line, MAX 20 words, plain text, no hashtags, no emojis.
Use ONLY these facts:
batter=${ball.batter}, bowler=${ball.bowler}, runs_bat=${ball.runs_bat}, extras=${ball.extras}, extra_type=${ball.extra_type ?? 'none'}, wicket=${ball.wicket}, wicket_type=${ball.wicket_type ?? 'none'}, over=${ball.over}.${ball.ball_in_over}, score=${snap.active.runs}/${snap.active.wickets} (${snap.active.overs}).`;
      const raw = await this.llm.generateText(prompt, { maxTokens: 50, temperature: 0.4 });
      if (raw) {
        const cleaned = trimToMaxWords(raw, 20);
        if (cleaned.length >= 5) return cleaned;
      }
    }
    return deterministicCommentary(ball, snap);
  }
}
