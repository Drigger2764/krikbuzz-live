import { getBallsForGame, mapBallRow } from '../db/ballRepo.js';
import type { Db } from '../db/index.js';
import type { BallRecord, ExtraType, MatchRecord } from '../types.js';
import { computeScore, getPhase, MAX_LEGAL_BALLS, MAX_WICKETS, TOTAL_OVERS } from './scoring.js';
import { MATCH_SQUADS, TEAM_MARINERS, TEAM_STRIKERS, type TeamSquad } from './teams.js';

export interface SimulatorHooks {
  onBallInserted?: (matchId: string, ball: BallRecord, isFirstBallOfOver: boolean, overCompleted: boolean, inningsCompleted: boolean, gameCompleted: boolean) => Promise<void> | void;
  onGameStarted?: (matchId: string, game: number) => Promise<void> | void;
}

interface SimInningsState {
  innings: 1 | 2;
  legalBalls: number;
  runs: number;
  wickets: number;
  overNumber: number;         // 1-indexed next over to bowl into
  legalInOver: number;        // 0..5 before ball
  striker: string;
  nonStriker: string;
  nextBatterIdx: number;
  bowlerIdx: number;
  target: number | null;
}

interface Outcome {
  legal: boolean;
  runs_bat: number;
  extras: number;
  extra_type: ExtraType;
  wicket: boolean;
  wicket_type: string | null;
}

function pickWeighted<T>(items: Array<{ item: T; weight: number }>): T {
  const total = items.reduce((sum, x) => sum + x.weight, 0);
  let r = Math.random() * total;
  for (const x of items) {
    r -= x.weight;
    if (r <= 0) return x.item;
  }
  return items[items.length - 1].item;
}

function sampleOutcome(phase: 'powerplay' | 'middle' | 'death'): Outcome {
  // Powerplay (1-6) and death overs (17-20) are more aggressive with boundaries & wickets.
  const weights: Array<{ item: Outcome; weight: number }> =
    phase === 'powerplay'
      ? [
          { item: { legal: true, runs_bat: 0, extras: 0, extra_type: null, wicket: false, wicket_type: null }, weight: 28 },
          { item: { legal: true, runs_bat: 1, extras: 0, extra_type: null, wicket: false, wicket_type: null }, weight: 28 },
          { item: { legal: true, runs_bat: 2, extras: 0, extra_type: null, wicket: false, wicket_type: null }, weight: 9 },
          { item: { legal: true, runs_bat: 3, extras: 0, extra_type: null, wicket: false, wicket_type: null }, weight: 1 },
          { item: { legal: true, runs_bat: 4, extras: 0, extra_type: null, wicket: false, wicket_type: null }, weight: 16 },
          { item: { legal: true, runs_bat: 6, extras: 0, extra_type: null, wicket: false, wicket_type: null }, weight: 7 },
          { item: { legal: true, runs_bat: 0, extras: 0, extra_type: null, wicket: true, wicket_type: 'caught' }, weight: 3.5 },
          { item: { legal: true, runs_bat: 0, extras: 0, extra_type: null, wicket: true, wicket_type: 'bowled' }, weight: 1.5 },
          { item: { legal: false, runs_bat: 0, extras: 1, extra_type: 'wide', wicket: false, wicket_type: null }, weight: 4 },
          { item: { legal: false, runs_bat: 0, extras: 1, extra_type: 'noball', wicket: false, wicket_type: null }, weight: 1.2 },
          { item: { legal: true, runs_bat: 0, extras: 1, extra_type: 'legbye', wicket: false, wicket_type: null }, weight: 0.8 },
        ]
      : phase === 'death'
        ? [
            { item: { legal: true, runs_bat: 0, extras: 0, extra_type: null, wicket: false, wicket_type: null }, weight: 18 },
            { item: { legal: true, runs_bat: 1, extras: 0, extra_type: null, wicket: false, wicket_type: null }, weight: 24 },
            { item: { legal: true, runs_bat: 2, extras: 0, extra_type: null, wicket: false, wicket_type: null }, weight: 12 },
            { item: { legal: true, runs_bat: 3, extras: 0, extra_type: null, wicket: false, wicket_type: null }, weight: 1 },
            { item: { legal: true, runs_bat: 4, extras: 0, extra_type: null, wicket: false, wicket_type: null }, weight: 16 },
            { item: { legal: true, runs_bat: 6, extras: 0, extra_type: null, wicket: false, wicket_type: null }, weight: 13 },
            { item: { legal: true, runs_bat: 0, extras: 0, extra_type: null, wicket: true, wicket_type: 'caught' }, weight: 5 },
            { item: { legal: true, runs_bat: 0, extras: 0, extra_type: null, wicket: true, wicket_type: 'bowled' }, weight: 2 },
            { item: { legal: true, runs_bat: 0, extras: 0, extra_type: null, wicket: true, wicket_type: 'run out' }, weight: 1 },
            { item: { legal: false, runs_bat: 0, extras: 1, extra_type: 'wide', wicket: false, wicket_type: null }, weight: 5 },
            { item: { legal: false, runs_bat: 0, extras: 1, extra_type: 'noball', wicket: false, wicket_type: null }, weight: 2 },
            { item: { legal: true, runs_bat: 0, extras: 1, extra_type: 'bye', wicket: false, wicket_type: null }, weight: 1 },
          ]
        : [
            { item: { legal: true, runs_bat: 0, extras: 0, extra_type: null, wicket: false, wicket_type: null }, weight: 30 },
            { item: { legal: true, runs_bat: 1, extras: 0, extra_type: null, wicket: false, wicket_type: null }, weight: 38 },
            { item: { legal: true, runs_bat: 2, extras: 0, extra_type: null, wicket: false, wicket_type: null }, weight: 10 },
            { item: { legal: true, runs_bat: 3, extras: 0, extra_type: null, wicket: false, wicket_type: null }, weight: 1 },
            { item: { legal: true, runs_bat: 4, extras: 0, extra_type: null, wicket: false, wicket_type: null }, weight: 8 },
            { item: { legal: true, runs_bat: 6, extras: 0, extra_type: null, wicket: false, wicket_type: null }, weight: 4 },
            { item: { legal: true, runs_bat: 0, extras: 0, extra_type: null, wicket: true, wicket_type: 'caught' }, weight: 2.5 },
            { item: { legal: true, runs_bat: 0, extras: 0, extra_type: null, wicket: true, wicket_type: 'lbw' }, weight: 1.5 },
            { item: { legal: false, runs_bat: 0, extras: 1, extra_type: 'wide', wicket: false, wicket_type: null }, weight: 3 },
            { item: { legal: false, runs_bat: 0, extras: 1, extra_type: 'noball', wicket: false, wicket_type: null }, weight: 1 },
            { item: { legal: true, runs_bat: 0, extras: 1, extra_type: 'legbye', wicket: false, wicket_type: null }, weight: 1 },
          ];

  return pickWeighted(weights);
}

function getSquads(matchId: string): { teamA: TeamSquad; teamB: TeamSquad } {
  return MATCH_SQUADS[matchId] ?? { teamA: TEAM_MARINERS, teamB: TEAM_STRIKERS };
}

/**
 * Reconstructs live simulator cursor purely from existing DB balls so restarts
 * are idempotent and resume mid-over with exact strike/bowler continuity.
 */
function deriveStateFromBalls(balls: BallRecord[], matchId: string): {
  game: number;
  state: SimInningsState;
  gameComplete: boolean;
} {
  const { teamA, teamB } = getSquads(matchId);
  if (balls.length === 0) {
    return {
      game: 1,
      gameComplete: false,
      state: {
        innings: 1,
        legalBalls: 0,
        runs: 0,
        wickets: 0,
        overNumber: 1,
        legalInOver: 0,
        striker: teamA.players[0],
        nonStriker: teamA.players[1],
        nextBatterIdx: 2,
        bowlerIdx: 0,
        target: null,
      },
    };
  }

  const game = balls[balls.length - 1].game;
  const snap = computeScore(balls, teamA.name, teamB.name, game);

  if (snap.gameComplete) {
    return {
      game,
      gameComplete: true,
      state: {
        innings: 2,
        legalBalls: snap.active.legalBalls,
        runs: snap.active.runs,
        wickets: snap.active.wickets,
        overNumber: TOTAL_OVERS,
        legalInOver: snap.active.legalBalls % 6,
        striker: teamB.players[0],
        nonStriker: teamB.players[1],
        nextBatterIdx: 2,
        bowlerIdx: 0,
        target: snap.target,
      },
    };
  }

  const innings: 1 | 2 = snap.innings1.completed ? 2 : 1;
  const battingSquad = innings === 1 ? teamA : teamB;
  const innBalls = balls.filter((b) => b.innings === innings);

  if (innBalls.length === 0) {
    return {
      game,
      gameComplete: false,
      state: {
        innings,
        legalBalls: 0,
        runs: 0,
        wickets: 0,
        overNumber: 1,
        legalInOver: 0,
        striker: battingSquad.players[0],
        nonStriker: battingSquad.players[1],
        nextBatterIdx: 2,
        bowlerIdx: 0,
        target: snap.target,
      },
    };
  }

  // Replay lightweight strike state across innings balls to stay exact on resume.
  let striker = battingSquad.players[0];
  let nonStriker = battingSquad.players[1];
  let nextBatterIdx = 2;
  let legalBalls = 0;
  let runs = 0;
  let wickets = 0;

  for (const b of innBalls) {
    runs += b.runs_bat + b.extras;
    const prevCompletedOvers = Math.floor(legalBalls / 6);
    if (b.legal) legalBalls += 1;

    if (b.wicket) {
      wickets += 1;
      const outName = b.dismissed || b.batter;
      if (nextBatterIdx < battingSquad.players.length) {
        const incoming = battingSquad.players[nextBatterIdx++];
        if (outName === striker) striker = incoming;
        else nonStriker = incoming;
      }
    } else {
      const crossingRuns = b.runs_bat + (b.extra_type === 'bye' || b.extra_type === 'legbye' ? b.extras : 0);
      if (crossingRuns % 2 === 1) {
        [striker, nonStriker] = [nonStriker, striker];
      }
    }

    const newCompletedOvers = Math.floor(legalBalls / 6);
    if (newCompletedOvers > prevCompletedOvers) {
      [striker, nonStriker] = [nonStriker, striker];
    }
  }

  const completedOvers = Math.floor(legalBalls / 6);
  const legalInOver = legalBalls % 6;

  return {
    game,
    gameComplete: false,
    state: {
      innings,
      legalBalls,
      runs,
      wickets,
      overNumber: Math.min(TOTAL_OVERS, completedOvers + 1),
      legalInOver,
      striker,
      nonStriker,
      nextBatterIdx,
      bowlerIdx: completedOvers % 5,
      target: snap.target,
    },
  };
}

/**
 * T20 match simulator. Always on for 'demo' in production, ticking every ~2.5s.
 * Each tick commits the ball transactionally with a monotonic seq, publishes to
 * the WS hub IMMEDIATELY, and only then runs async hooks (commentary / scoring).
 */
export class MatchSimulator {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running = false;
  private stepping = false;
  private pauseUntil = 0;

  constructor(
    private readonly db: Db,
    private readonly matchId: string,
    private readonly tickMs: number,
    private readonly interGameMs: number,
    private readonly hooks: SimulatorHooks = {}
  ) {}

  isRunning(): boolean {
    return this.running;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.scheduleNext(50);
  }

  stop(): void {
    this.running = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private scheduleNext(delayMs: number): void {
    if (!this.running) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(async () => {
      try {
        if (Date.now() < this.pauseUntil) {
          this.scheduleNext(Math.min(500, this.pauseUntil - Date.now()));
          return;
        }
        await this.step();
      } catch (err) {
        console.error(`[sim:${this.matchId}] tick error:`, err);
      } finally {
        if (this.running) {
          const nextDelay = this.pauseUntil > Date.now()
            ? Math.min(1000, this.pauseUntil - Date.now())
            : this.tickMs;
          this.scheduleNext(nextDelay);
        }
      }
    }, delayMs);
    this.timer.unref?.();
  }

  async step(): Promise<BallRecord | null> {
    if (this.stepping) return null;
    this.stepping = true;

    try {
      const { teamA, teamB } = getSquads(this.matchId);

      // Transactionally lock match row, read latest game state, and insert next ball with monotonic seq.
      const txResult = await this.db.transaction(async (client) => {
        const matchRes = await client.query<MatchRecord>(
          `SELECT id, team_a, team_b, status, current_game FROM matches WHERE id = $1 FOR UPDATE`,
          [this.matchId]
        );
        const match = matchRes.rows[0];
        if (!match) return null;

        let currentGame = Number(match.current_game);
        let gameBalls = await getBallsForGame(client as unknown as Db, this.matchId, currentGame);
        let derived = deriveStateFromBalls(gameBalls, this.matchId);
        let startedNewGame = false;

        if (derived.gameComplete) {
          currentGame += 1;
          startedNewGame = true;
          gameBalls = [];
          derived = deriveStateFromBalls([], this.matchId);
          await client.query(`UPDATE matches SET current_game = $2 WHERE id = $1`, [
            this.matchId,
            currentGame,
          ]);
        }

        const st = derived.state;
        const bowlingSquad = st.innings === 1 ? teamB : teamA;
        const bowler = bowlingSquad.bowlers[st.bowlerIdx % bowlingSquad.bowlers.length];
        const phase = getPhase(st.legalBalls);
        const outcome = sampleOutcome(phase);

        const isFirstBallOfOver =
          !gameBalls.some((b) => b.innings === st.innings && b.over === st.overNumber);

        const newLegalInOver = outcome.legal ? st.legalInOver + 1 : st.legalInOver;
        const newLegalTotal = st.legalBalls + (outcome.legal ? 1 : 0);
        const newRuns = st.runs + outcome.runs_bat + outcome.extras;
        const newWickets = st.wickets + (outcome.wicket ? 1 : 0);

        const overCompleted = outcome.legal && newLegalInOver === 6;
        const chased = st.target !== null && newRuns >= st.target;
        const inningsCompleted = newWickets >= MAX_WICKETS || newLegalTotal >= MAX_LEGAL_BALLS || chased;
        const gameCompleted = st.innings === 2 && inningsCompleted;

        const maxSeqRes = await client.query<{ max_seq: string | number }>(
          `SELECT COALESCE(MAX(seq), 0) AS max_seq FROM balls WHERE match_id = $1`,
          [this.matchId]
        );
        const nextSeq = Number(maxSeqRes.rows[0]?.max_seq ?? 0) + 1;

        const insertRes = await client.query<Record<string, unknown>>(
          `INSERT INTO balls (
             match_id, seq, game, innings, over, ball_in_over, legal,
             batter, bowler, runs_bat, extras, extra_type,
             wicket, wicket_type, dismissed, commentary
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
           RETURNING match_id, seq, game, innings, over, ball_in_over, legal,
                     batter, bowler, runs_bat, extras, extra_type,
                     wicket, wicket_type, dismissed, commentary, created_at`,
          [
            this.matchId,
            nextSeq,
            currentGame,
            st.innings,
            st.overNumber,
            newLegalInOver,
            outcome.legal,
            st.striker,
            bowler,
            outcome.runs_bat,
            outcome.extras,
            outcome.extra_type,
            outcome.wicket,
            outcome.wicket_type,
            outcome.wicket ? st.striker : null,
            null,
          ]
        );

        const ball = mapBallRow(insertRes.rows[0] as unknown as Parameters<typeof mapBallRow>[0]);
        return {
          ball,
          startedNewGame,
          isFirstBallOfOver,
          overCompleted,
          inningsCompleted,
          gameCompleted,
        };
      });

      if (!txResult) return null;

      if (txResult.gameCompleted && this.interGameMs > 0) {
        this.pauseUntil = Date.now() + this.interGameMs;
      }

      if (txResult.startedNewGame) {
        await this.hooks.onGameStarted?.(this.matchId, txResult.ball.game);
      }

      await this.hooks.onBallInserted?.(
        this.matchId,
        txResult.ball,
        txResult.isFirstBallOfOver,
        txResult.overCompleted,
        txResult.inningsCompleted,
        txResult.gameCompleted
      );

      return txResult.ball;
    } finally {
      this.stepping = false;
    }
  }
}
