import { getBallsForGame } from '../db/ballRepo.js';
import { isUniqueViolation, type Db } from '../db/index.js';
import { computeScore, TOTAL_OVERS } from '../cricket/scoring.js';
import type { WsHub } from '../hub/wsHub.js';
import type {
  LeaderboardEntry,
  MatchRecord,
  PredictionBucket,
  PredictionRow,
  PublicUser,
} from '../types.js';
import { bucketForRuns, scorePrediction } from './scoring.js';

export interface OpenPredictionWindow {
  game: number;
  innings: 1 | 2;
  over: number;
  locked: boolean;
}

export class PredictionService {
  constructor(
    private readonly db: Db,
    private readonly hub: WsHub
  ) {}

  async computeWindow(matchId: string): Promise<{ match: MatchRecord; open: OpenPredictionWindow | null; lockedOvers: Array<{ innings: number; over: number }>; currentInnings: 1 | 2; game: number }> {
    const matchRes = await this.db.query<MatchRecord>(
      `SELECT id, team_a, team_b, status, current_game FROM matches WHERE id = $1`,
      [matchId]
    );
    const match = matchRes.rows[0];
    if (!match) {
      throw new Error('Match not found');
    }
    const game = Number(match.current_game);
    const balls = await getBallsForGame(this.db, matchId, game);
    const snap = computeScore(balls, match.team_a, match.team_b, game);

    const lockedSet = new Set<string>();
    const lockedOvers: Array<{ innings: number; over: number }> = [];
    for (const b of balls) {
      const k = `${b.innings}:${b.over}`;
      if (!lockedSet.has(k)) {
        lockedSet.add(k);
        lockedOvers.push({ innings: b.innings, over: b.over });
      }
    }

    if (snap.gameComplete || match.status !== 'live') {
      return { match, open: null, lockedOvers, currentInnings: snap.currentInnings, game };
    }

    const active = snap.active;
    const completedOvers = Math.floor(active.legalBalls / 6);
    const nextOver = completedOvers + 1;
    if (nextOver > TOTAL_OVERS || active.completed) {
      return { match, open: null, lockedOvers, currentInnings: snap.currentInnings, game };
    }

    // Over is locked the instant its first ball (legal OR extra) is bowled.
    const started = balls.some((b) => b.innings === snap.currentInnings && b.over === nextOver);
    return {
      match,
      game,
      currentInnings: snap.currentInnings,
      lockedOvers,
      open: {
        game,
        innings: snap.currentInnings,
        over: nextOver,
        locked: started,
      },
    };
  }

  async getState(matchId: string, user?: PublicUser) {
    const info = await this.computeWindow(matchId);
    let myPredictions: PredictionRow[] = [];
    let streak = 0;

    if (user) {
      const res = await this.db.query<PredictionRow>(
        `SELECT id, match_id, user_id, game, innings, over, bucket, points, scored
         FROM predictions
         WHERE match_id = $1 AND user_id = $2
         ORDER BY game DESC, innings DESC, over DESC
         LIMIT 25`,
        [matchId, user.id]
      );
      myPredictions = res.rows.map((r) => ({
        ...r,
        id: Number(r.id),
        user_id: Number(r.user_id),
        game: Number(r.game),
        innings: Number(r.innings),
        over: Number(r.over),
        points: Number(r.points),
        scored: Boolean(r.scored),
      }));

      for (const p of myPredictions) {
        if (!p.scored) continue;
        if (p.points > 0) streak += 1;
        else break;
      }
    }

    const board = await this.leaderboard(matchId, user);
    return {
      game: info.game,
      innings: info.currentInnings,
      openWindow: info.open,
      myPredictions,
      streak,
      leaderboard: board.leaderboard,
      myRank: board.myRank,
    };
  }

  async submit(
    matchId: string,
    user: PublicUser,
    body: { innings: number; over: number; bucket: string }
  ): Promise<{ status: number; body: Record<string, unknown> }> {
    const bucket = body.bucket as PredictionBucket;
    if (!['0-5', '6-10', '11+'].includes(bucket)) {
      return { status: 400, body: { error: 'Bucket must be "0-5", "6-10", or "11+"' } };
    }
    if (!Number.isInteger(body.over) || body.over < 1 || body.over > TOTAL_OVERS) {
      return { status: 400, body: { error: `Over must be an integer between 1 and ${TOTAL_OVERS}` } };
    }
    if (body.innings !== 1 && body.innings !== 2) {
      return { status: 400, body: { error: 'Innings must be 1 or 2' } };
    }

    const info = await this.computeWindow(matchId);
    if (info.match.status !== 'live') {
      return { status: 409, body: { error: 'Predictions are only open on live matches' } };
    }

    // Past innings rejected as locked.
    if (body.innings < info.currentInnings) {
      return { status: 409, body: { error: `Innings ${body.innings} is already completed` } };
    }

    // Future innings not yet started.
    if (body.innings > info.currentInnings) {
      return { status: 400, body: { error: `Innings ${body.innings} has not started yet` } };
    }

    // Any over with at least one ball bowled (or already completed) is locked server-side.
    const alreadyStarted = info.lockedOvers.some(
      (lo) => lo.innings === body.innings && lo.over === body.over
    );
    if (alreadyStarted) {
      return {
        status: 409,
        body: { error: `Over ${body.over} is locked because its first ball has been bowled` },
      };
    }

    if (!info.open || body.over < info.open.over) {
      return { status: 409, body: { error: `Over ${body.over} is already locked` } };
    }

    if (body.over > info.open.over) {
      return {
        status: 400,
        body: { error: `Predictions are currently open only for Over ${info.open.over}` },
      };
    }

    try {
      const insert = await this.db.query<PredictionRow>(
        `INSERT INTO predictions (match_id, user_id, game, innings, over, bucket, points, scored)
         VALUES ($1, $2, $3, $4, $5, $6, 0, FALSE)
         RETURNING id, match_id, user_id, game, innings, over, bucket, points, scored`,
        [matchId, user.id, info.game, body.innings, body.over, bucket]
      );
      const row = insert.rows[0];
      return {
        status: 201,
        body: {
          prediction: {
            ...row,
            id: Number(row.id),
            user_id: Number(row.user_id),
            game: Number(row.game),
            innings: Number(row.innings),
            over: Number(row.over),
            points: Number(row.points),
            scored: Boolean(row.scored),
          },
        },
      };
    } catch (err) {
      if (isUniqueViolation(err)) {
        return {
          status: 409,
          body: { error: `You already submitted a prediction for Innings ${body.innings}, Over ${body.over}` },
        };
      }
      throw err;
    }
  }

  /**
   * Idempotent over scoring inside a single transaction.
   * Only unscored rows (`scored = FALSE`) are updated, so retries never double-count.
   */
  async scoreOver(
    matchId: string,
    game: number,
    innings: 1 | 2,
    over: number
  ): Promise<{ actualRuns: number; actualBucket: PredictionBucket; deltas: Record<number, number>; entries: LeaderboardEntry[] }> {
    const { actualRuns, actualBucket, deltas } = await this.db.transaction(async (client) => {
      const sumRes = await client.query<{ total: string | number }>(
        `SELECT COALESCE(SUM(runs_bat + extras), 0) AS total
         FROM balls
         WHERE match_id = $1 AND game = $2 AND innings = $3 AND over = $4`,
        [matchId, game, innings, over]
      );
      const totalRuns = Number(sumRes.rows[0]?.total ?? 0);
      const actual = bucketForRuns(totalRuns);

      const pending = await client.query<{ id: number; user_id: number; bucket: PredictionBucket }>(
        `SELECT id, user_id, bucket FROM predictions
         WHERE match_id = $1 AND game = $2 AND innings = $3 AND over = $4 AND scored = FALSE
         FOR UPDATE`,
        [matchId, game, innings, over]
      );

      const userDeltas: Record<number, number> = {};
      for (const row of pending.rows) {
        const result = scorePrediction(row.bucket, totalRuns);
        await client.query(
          `UPDATE predictions SET points = $2, scored = TRUE WHERE id = $1 AND scored = FALSE`,
          [row.id, result.points]
        );
        const uid = Number(row.user_id);
        userDeltas[uid] = (userDeltas[uid] ?? 0) + result.points;
      }

      return { actualRuns: totalRuns, actualBucket: actual, deltas: userDeltas };
    });

    const board = await this.leaderboard(matchId);
    await this.hub.publish(matchId, {
      type: 'leaderboard',
      matchId,
      game,
      innings,
      over,
      entries: board.leaderboard,
      deltas,
    });

    return { actualRuns, actualBucket, deltas, entries: board.leaderboard };
  }

  async leaderboard(
    matchId: string,
    user?: PublicUser
  ): Promise<{ leaderboard: LeaderboardEntry[]; myRank: LeaderboardEntry | null }> {
    const res = await this.db.query<{
      user_id: string | number;
      name: string;
      points: string | number;
      hits: string | number;
      nears: string | number;
      total_predictions: string | number;
    }>(
      `SELECT p.user_id,
              u.name,
              COALESCE(SUM(p.points), 0) AS points,
              COUNT(*) FILTER (WHERE p.scored = TRUE AND p.points = 10) AS hits,
              COUNT(*) FILTER (WHERE p.scored = TRUE AND p.points = 3) AS nears,
              COUNT(*) AS total_predictions
       FROM predictions p
       JOIN users u ON u.id = p.user_id
       WHERE p.match_id = $1
       GROUP BY p.user_id, u.name
       ORDER BY points DESC, hits DESC, nears DESC, u.name ASC
       LIMIT 50`,
      [matchId]
    );

    const leaderboard: LeaderboardEntry[] = res.rows.map((r, idx) => ({
      userId: Number(r.user_id),
      name: r.name,
      points: Number(r.points),
      hits: Number(r.hits),
      nears: Number(r.nears),
      totalPredictions: Number(r.total_predictions),
      rank: idx + 1,
    }));

    const myRank = user ? leaderboard.find((e) => e.userId === user.id) ?? null : null;
    return { leaderboard, myRank };
  }
}
