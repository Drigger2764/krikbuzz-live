import type { Db } from '../db/index.js';
import type { WsHub } from '../hub/wsHub.js';
import type { InningsScore } from '../types.js';
import type { LlmClient } from './llm.js';

export function buildDeterministicSummary(inn: InningsScore): string {
  const topBat = [...inn.batters].sort((a, b) => b.runs - a.runs)[0];
  const topBowl = [...inn.bowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
  const bestOver = [...inn.overSummaries].sort((a, b) => b.runs - a.runs)[0];

  const h1 = `${inn.battingTeam} posted ${inn.runs}/${inn.wickets} in ${inn.overs} overs (RR ${inn.runRate}).`;
  const h2 = topBat
    ? `Top bat: ${topBat.name} with ${topBat.runs} off ${topBat.balls} (${topBat.fours} fours, ${topBat.sixes} sixes).`
    : `Boundaries tallied ${inn.fours} fours and ${inn.sixes} sixes.`;
  const h3 =
    topBowl && topBowl.wickets > 0
      ? `Pick of the attack: ${topBowl.name} took ${topBowl.wickets}/${topBowl.runs} in ${topBowl.overs}.`
      : bestOver
        ? `Biggest over: Over ${bestOver.over} yielded ${bestOver.runs} runs.`
        : `Extras contributed ${inn.extras.total} runs.`;

  return `${h1}\n${h2}\n${h3}`;
}

export class SummaryService {
  constructor(
    private readonly db: Db,
    private readonly hub: WsHub,
    private readonly llm: LlmClient | null
  ) {}

  async listForGame(matchId: string, game: number): Promise<Array<{ innings: number; text: string }>> {
    const res = await this.db.query<{ innings: number; text: string }>(
      `SELECT innings, text FROM innings_summaries WHERE match_id = $1 AND game = $2 ORDER BY innings ASC`,
      [matchId, game]
    );
    return res.rows.map((r) => ({ innings: Number(r.innings), text: r.text }));
  }

  async generateAndPublish(matchId: string, game: number, inningsScore: InningsScore): Promise<string> {
    const fallback = buildDeterministicSummary(inningsScore);
    let text = fallback;

    if (this.llm && this.llm.isConfigured()) {
      const topBat = [...inningsScore.batters].sort((a, b) => b.runs - a.runs)[0];
      const topBowl = [...inningsScore.bowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
      const facts = {
        team: inningsScore.battingTeam,
        runs: inningsScore.runs,
        wickets: inningsScore.wickets,
        overs: inningsScore.overs,
        runRate: inningsScore.runRate,
        fours: inningsScore.fours,
        sixes: inningsScore.sixes,
        topBat: topBat ? { name: topBat.name, runs: topBat.runs, balls: topBat.balls } : null,
        topBowl: topBowl ? { name: topBowl.name, wickets: topBowl.wickets, runs: topBowl.runs, overs: topBowl.overs } : null,
      };
      const raw = await this.llm.generateText(
        `Write EXACTLY 3 crisp one-line cricket innings highlights separated by newlines. No bullet symbols, no emojis, use ONLY these facts:\n${JSON.stringify(facts)}`,
        { maxTokens: 140, temperature: 0.2 }
      );
      if (raw) {
        const lines = raw.split('\n').map((l) => l.replace(/^[-*•\d.]+\s*/, '').trim()).filter(Boolean);
        if (lines.length >= 3) {
          text = lines.slice(0, 3).join('\n');
        }
      }
    }

    await this.db.query(
      `INSERT INTO innings_summaries (match_id, game, innings, text)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (match_id, game, innings) DO UPDATE SET text = EXCLUDED.text`,
      [matchId, game, inningsScore.innings, text]
    );

    await this.hub.publish(matchId, {
      type: 'innings_summary',
      matchId,
      game,
      innings: inningsScore.innings,
      text,
    });

    return text;
  }
}
