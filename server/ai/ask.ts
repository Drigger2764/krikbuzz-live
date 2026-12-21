import { getBallsForGame } from '../db/ballRepo.js';
import type { Db } from '../db/index.js';
import { computeScore } from '../cricket/scoring.js';
import type { MatchRecord } from '../types.js';
import type { LlmClient } from './llm.js';

export const ALLOWED_INTENTS = [
  'top_scorer',
  'top_wicket_taker',
  'current_score',
  'run_rate',
  'last_over',
  'boundaries',
  'sixes',
  'player_stats',
  'required_rate',
  'partnership',
  'fall_of_wickets',
  'predictions_leader',
  'unsupported',
] as const;

export type AskIntent = (typeof ALLOWED_INTENTS)[number];

export interface ParsedIntent {
  intent: AskIntent;
  player?: string;
}

const REFUSAL_TEXT =
  'I can only answer grounded live-match questions. Try asking about: current score, run rate, required rate, top scorer, top wicket taker, last over, boundaries, sixes, player stats, current partnership, fall of wickets, or predictions leader.';

/**
 * Deterministic keyword fallback when the LLM is unavailable or times out.
 */
export function classifyIntentByKeyword(question: string, knownPlayers: string[]): ParsedIntent {
  const q = question.toLowerCase();

  // Weather, trivia, politics, future predictions are explicitly unsupported.
  if (/(weather|rain tomorrow|who will win|president|capital|stock|bitcoin|joke|recipe|world cup 2011|kohli|rohit|dhoni|bumrah|tendulkar)/.test(q)) {
    // Allow if the player happens to be in the current match squad.
    const matchedReal = knownPlayers.find((p) => q.includes(p.toLowerCase()) || q.includes(p.split(' ')[0].toLowerCase()));
    if (!matchedReal) return { intent: 'unsupported' };
  }

  if (/(predict|leaderboard|leader|top fan|most points)/.test(q)) return { intent: 'predictions_leader' };
  if (/(fall of wicket|fow|wickets fell|when did .* fall)/.test(q)) return { intent: 'fall_of_wickets' };
  if (/(partnership|stand)/.test(q)) return { intent: 'partnership' };
  if (/(required rate|rrr|need to win|runs needed|chase)/.test(q)) return { intent: 'required_rate' };
  if (/(last over|previous over|recent over)/.test(q)) return { intent: 'last_over' };
  if (/(six|sixes|maximum|maximums)/.test(q)) return { intent: 'sixes' };
  if (/(boundar|fours|\b4s\b)/.test(q)) return { intent: 'boundaries' };
  if (/(top wicket|most wicket|best bowler|leading bowler|highest wicket)/.test(q)) return { intent: 'top_wicket_taker' };
  if (/(top scorer|highest scorer|most runs|leading scorer|orange cap)/.test(q)) return { intent: 'top_scorer' };
  if (/(run rate|\bcrr\b|scoring rate)/.test(q)) return { intent: 'run_rate' };
  if (/(current score|what is the score|score\b|how many runs)/.test(q)) return { intent: 'current_score' };

  const matchedPlayer = knownPlayers.find((p) => {
    const full = p.toLowerCase();
    const parts = full.split(' ');
    return q.includes(full) || parts.some((part) => part.length > 3 && q.includes(part));
  });
  if (matchedPlayer) return { intent: 'player_stats', player: matchedPlayer };

  return { intent: 'unsupported' };
}

/**
 * Extracts every numeric token from a string and verifies each appears in the allowed
 * ground-truth number set. Prevents the LLM from ever hallucinating stats.
 */
export function extractNumbers(text: string): number[] {
  const matches = text.match(/\d+(?:\.\d+)?/g) ?? [];
  return matches.map((m) => Number(m)).filter((n) => Number.isFinite(n));
}

export function collectFactNumbers(value: unknown, out = new Set<number>()): Set<number> {
  if (typeof value === 'number' && Number.isFinite(value)) {
    out.add(value);
    out.add(Math.round(value));
    out.add(Math.round(value * 10) / 10);
    out.add(Math.round(value * 100) / 100);
  } else if (typeof value === 'string') {
    for (const n of extractNumbers(value)) {
      out.add(n);
      out.add(Math.round(n));
    }
  } else if (Array.isArray(value)) {
    for (const item of value) collectFactNumbers(item, out);
  } else if (value && typeof value === 'object') {
    for (const v of Object.values(value)) collectFactNumbers(v, out);
  }
  return out;
}

export function allNumbersGrounded(answer: string, facts: Record<string, unknown>): boolean {
  const allowed = collectFactNumbers(facts);
  const found = extractNumbers(answer);
  for (const num of found) {
    let ok = false;
    for (const candidate of allowed) {
      if (Math.abs(num - candidate) < 0.005) {
        ok = true;
        break;
      }
    }
    if (!ok) return false;
  }
  return true;
}

export interface AskResult {
  intent: AskIntent;
  answer: string;
  factsUsed: string[];
  facts: Record<string, unknown>;
  groundedFallback: boolean;
}

export class AskService {
  constructor(
    private readonly db: Db,
    private readonly llm: LlmClient | null
  ) {}

  private async classifyIntent(question: string, knownPlayers: string[]): Promise<ParsedIntent> {
    if (this.llm && this.llm.isConfigured()) {
      const prompt = `Map this cricket question to ONE intent from: ${ALLOWED_INTENTS.join(', ')}.
Known players in this match: ${knownPlayers.join(', ')}.
Return ONLY valid JSON like {"intent":"top_scorer"} or {"intent":"player_stats","player":"Exact Name"}.
If the question is unrelated, speculative, or about players not in this match, return {"intent":"unsupported"}.
Question: ${JSON.stringify(question)}`;
      const raw = await this.llm.generateText(prompt, { maxTokens: 60, temperature: 0 });
      if (raw) {
        try {
          const match = raw.match(/\{[\s\S]*\}/);
          if (match) {
            const parsed = JSON.parse(match[0]) as { intent?: string; player?: string };
            if (parsed.intent && (ALLOWED_INTENTS as readonly string[]).includes(parsed.intent)) {
              return { intent: parsed.intent as AskIntent, player: parsed.player };
            }
          }
        } catch {
          // Fall through to keyword classifier.
        }
      }
    }
    return classifyIntentByKeyword(question, knownPlayers);
  }

  async answer(matchId: string, question: string): Promise<{ status: number; body: Record<string, unknown> }> {
    const matchRes = await this.db.query<MatchRecord>(
      `SELECT id, team_a, team_b, status, current_game FROM matches WHERE id = $1`,
      [matchId]
    );
    const match = matchRes.rows[0];
    if (!match) {
      return { status: 404, body: { error: 'Match not found' } };
    }

    const game = Number(match.current_game);
    const balls = await getBallsForGame(this.db, matchId, game);
    const snap = computeScore(balls, match.team_a, match.team_b, game);

    const allBatters = [...snap.innings1.batters, ...(snap.innings2?.batters ?? [])];
    const allBowlers = [...snap.innings1.bowlers, ...(snap.innings2?.bowlers ?? [])];
    const knownPlayers = Array.from(new Set([...allBatters.map((b) => b.name), ...allBowlers.map((bw) => bw.name)]));

    const parsed = await this.classifyIntent(question, knownPlayers);
    if (parsed.intent === 'unsupported') {
      return {
        status: 200,
        body: {
          answer: REFUSAL_TEXT,
          intent: 'unsupported',
          factsUsed: [],
          facts: {},
          groundedFallback: false,
        },
      };
    }

    // Step 2: compute facts ONLY via parameterized queries / pure computeScore.
    let facts: Record<string, unknown> = {};
    let factsUsed: string[] = [];
    let templateAnswer = '';

    switch (parsed.intent) {
      case 'current_score': {
        facts = {
          battingTeam: snap.active.battingTeam,
          innings: snap.currentInnings,
          runs: snap.active.runs,
          wickets: snap.active.wickets,
          overs: snap.active.overs,
          target: snap.target,
        };
        factsUsed = ['active innings runs', 'wickets', 'overs'];
        templateAnswer = `${snap.active.battingTeam} are ${snap.active.runs}/${snap.active.wickets} after ${snap.active.overs} overs (Innings ${snap.currentInnings})${snap.target ? `, chasing ${snap.target}` : ''}.`;
        break;
      }
      case 'run_rate': {
        facts = {
          battingTeam: snap.active.battingTeam,
          runRate: snap.active.runRate,
          runs: snap.active.runs,
          overs: snap.active.overs,
        };
        factsUsed = ['run rate', 'runs', 'overs'];
        templateAnswer = `${snap.active.battingTeam} have a current run rate of ${snap.active.runRate} (${snap.active.runs} runs in ${snap.active.overs} overs).`;
        break;
      }
      case 'required_rate': {
        if (snap.currentInnings === 1 || snap.target === null) {
          facts = { innings: 1, runs: snap.active.runs, overs: snap.active.overs };
          factsUsed = ['innings state'];
          templateAnswer = `It is still Innings 1 (${snap.active.runs}/${snap.active.wickets} in ${snap.active.overs}), so there is no target or required rate yet.`;
        } else {
          facts = {
            battingTeam: snap.active.battingTeam,
            target: snap.target,
            runsNeeded: snap.runsNeeded,
            ballsRemaining: snap.ballsRemaining,
            requiredRate: snap.requiredRate,
          };
          factsUsed = ['target', 'runs needed', 'balls remaining', 'required rate'];
          templateAnswer =
            snap.runsNeeded === 0
              ? `${snap.active.battingTeam} have already reached the target of ${snap.target}.`
              : `${snap.active.battingTeam} need ${snap.runsNeeded} runs from ${snap.ballsRemaining} balls at a required rate of ${snap.requiredRate ?? 0}.`;
        }
        break;
      }
      case 'top_scorer': {
        const sorted = [...allBatters].sort((a, b) => b.runs - a.runs || a.balls - b.balls);
        if (sorted.length === 0) {
          facts = { runs: 0 };
          factsUsed = ['batting table'];
          templateAnswer = 'No batting data yet in this game.';
        } else {
          const top = sorted[0];
          facts = { name: top.name, runs: top.runs, balls: top.balls, fours: top.fours, sixes: top.sixes, strikeRate: top.strikeRate };
          factsUsed = ['batter runs', 'balls faced', 'fours', 'sixes', 'strike rate'];
          templateAnswer = `${top.name} is the top scorer with ${top.runs} runs off ${top.balls} balls (${top.fours} fours, ${top.sixes} sixes, SR ${top.strikeRate}).`;
        }
        break;
      }
      case 'top_wicket_taker': {
        const sorted = [...allBowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs);
        if (sorted.length === 0 || sorted[0].wickets === 0) {
          facts = { wickets: 0 };
          factsUsed = ['bowling table'];
          templateAnswer = 'No wickets have fallen yet in this game.';
        } else {
          const top = sorted[0];
          facts = { name: top.name, wickets: top.wickets, runsConceded: top.runs, overs: top.overs, economy: top.economy };
          factsUsed = ['bowler wickets', 'runs conceded', 'overs', 'economy'];
          templateAnswer = `${top.name} leads the wickets with ${top.wickets}/${top.runs} in ${top.overs} overs (economy ${top.economy}).`;
        }
        break;
      }
      case 'last_over': {
        const overs = snap.active.overSummaries;
        if (overs.length === 0) {
          facts = { over: 0 };
          factsUsed = ['over summaries'];
          templateAnswer = 'No deliveries bowled yet in this innings.';
        } else {
          const last = overs[overs.length - 1];
          facts = { over: last.over, bowler: last.bowler, runs: last.runs, wickets: last.wickets, legalBalls: last.legalBalls };
          factsUsed = ['last over runs', 'wickets', 'bowler'];
          templateAnswer = `Over ${last.over} bowled by ${last.bowler} went for ${last.runs} runs and ${last.wickets} wicket(s) (${last.legalBalls} legal balls).`;
        }
        break;
      }
      case 'boundaries': {
        const totalFours = snap.innings1.fours + (snap.innings2?.fours ?? 0);
        const totalSixes = snap.innings1.sixes + (snap.innings2?.sixes ?? 0);
        const total = totalFours + totalSixes;
        facts = { totalBoundaries: total, fours: totalFours, sixes: totalSixes };
        factsUsed = ['innings fours', 'innings sixes'];
        templateAnswer = `There have been ${total} boundaries so far in this game: ${totalFours} fours and ${totalSixes} sixes.`;
        break;
      }
      case 'sixes': {
        const totalSixes = snap.innings1.sixes + (snap.innings2?.sixes ?? 0);
        const activeSixes = snap.active.sixes;
        facts = { matchSixes: totalSixes, activeInningsSixes: activeSixes, innings: snap.currentInnings };
        factsUsed = ['sixes count'];
        templateAnswer = `There have been ${totalSixes} sixes in this game (${activeSixes} in Innings ${snap.currentInnings}).`;
        break;
      }
      case 'partnership': {
        const p = snap.active.currentPartnership;
        if (!p) {
          facts = { partnershipRuns: 0, partnershipBalls: 0 };
          factsUsed = ['current partnership'];
          templateAnswer = 'No active partnership right now.';
        } else {
          facts = { batterA: p.batterA, batterB: p.batterB, runs: p.runs, balls: p.balls };
          factsUsed = ['current partnership runs', 'balls'];
          templateAnswer = `The current partnership between ${p.batterA} and ${p.batterB} is worth ${p.runs} runs off ${p.balls} balls.`;
        }
        break;
      }
      case 'fall_of_wickets': {
        const fow = snap.active.fallOfWickets;
        if (fow.length === 0) {
          facts = { wickets: 0 };
          factsUsed = ['fall of wickets'];
          templateAnswer = `No wickets have fallen yet in Innings ${snap.currentInnings}.`;
        } else {
          const list = fow.map((f) => `${f.wicketNumber}-${f.runs} (${f.batter}, ${f.overs})`).join(', ');
          facts = { count: fow.length, wickets: fow.map((f) => ({ num: f.wicketNumber, runs: f.runs, overs: f.overs, batter: f.batter })) };
          factsUsed = ['fall of wickets log'];
          templateAnswer = `Fall of wickets (Innings ${snap.currentInnings}): ${list}.`;
        }
        break;
      }
      case 'player_stats': {
        const q = (parsed.player || question).toLowerCase();
        const bat = allBatters.find((b) => b.name.toLowerCase() === q || b.name.toLowerCase().includes(q));
        const bowl = allBowlers.find((bw) => bw.name.toLowerCase() === q || bw.name.toLowerCase().includes(q));
        if (!bat && !bowl) {
          return {
            status: 200,
            body: {
              answer: REFUSAL_TEXT,
              intent: 'unsupported',
              factsUsed: [],
              facts: {},
              groundedFallback: false,
            },
          };
        }
        facts = {
          player: bat?.name ?? bowl?.name,
          batting: bat ? { runs: bat.runs, balls: bat.balls, fours: bat.fours, sixes: bat.sixes, strikeRate: bat.strikeRate } : null,
          bowling: bowl ? { wickets: bowl.wickets, runs: bowl.runs, overs: bowl.overs, economy: bowl.economy } : null,
        };
        factsUsed = ['player scorecard row'];
        const parts: string[] = [];
        if (bat) parts.push(`batting ${bat.runs} (${bat.balls}b, ${bat.fours}x4, ${bat.sixes}x6, SR ${bat.strikeRate})`);
        if (bowl) parts.push(`bowling ${bowl.wickets}/${bowl.runs} in ${bowl.overs} (Econ ${bowl.economy})`);
        templateAnswer = `${bat?.name ?? bowl?.name}: ${parts.join(' · ')}.`;
        break;
      }
      case 'predictions_leader': {
        const res = await this.db.query<{ name: string; points: string | number; hits: string | number }>(
          `SELECT u.name, COALESCE(SUM(p.points), 0) AS points,
                  COUNT(*) FILTER (WHERE p.scored = TRUE AND p.points = 10) AS hits
           FROM predictions p
           JOIN users u ON u.id = p.user_id
           WHERE p.match_id = $1
           GROUP BY u.id, u.name
           ORDER BY points DESC, hits DESC, u.name ASC
           LIMIT 1`,
          [matchId]
        );
        const top = res.rows[0];
        if (!top) {
          facts = { totalPlayers: 0 };
          factsUsed = ['predictions leaderboard'];
          templateAnswer = 'No predictions have been scored on this match yet.';
        } else {
          facts = { name: top.name, points: Number(top.points), hits: Number(top.hits) };
          factsUsed = ['predictions leaderboard'];
          templateAnswer = `${top.name} leads the prediction table with ${Number(top.points)} points (${Number(top.hits)} exact hits).`;
        }
        break;
      }
    }

    // Step 3: Optional LLM phrasing strictly validated so NO invented number slips through.
    let finalAnswer = templateAnswer;
    let groundedFallback = false;

    if (this.llm && this.llm.isConfigured()) {
      const prompt = `Answer the cricket question in 1-2 concise sentences using ONLY the JSON facts below.
Do NOT add, estimate, or invent any number not present in the JSON facts. No emojis.
Question: ${JSON.stringify(question)}
Facts: ${JSON.stringify(facts)}`;
      const raw = await this.llm.generateText(prompt, { maxTokens: 110, temperature: 0.1 });
      if (raw) {
        if (allNumbersGrounded(raw, facts)) {
          finalAnswer = raw.trim();
        } else {
          // Discard ungrounded LLM output and return the exact deterministic template.
          finalAnswer = templateAnswer;
          groundedFallback = true;
        }
      }
    }

    return {
      status: 200,
      body: {
        answer: finalAnswer,
        intent: parsed.intent,
        factsUsed,
        facts,
        groundedFallback,
      },
    };
  }
}
