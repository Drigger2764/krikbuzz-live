import type { BallRecord } from '../types.js';
import type { Db, DbClient } from './index.js';

interface RawBallRow {
  match_id: string;
  seq: string | number;
  game: number;
  innings: number;
  over: number;
  ball_in_over: number;
  legal: boolean;
  batter: string;
  bowler: string;
  runs_bat: number;
  extras: number;
  extra_type: 'wide' | 'noball' | 'bye' | 'legbye' | null;
  wicket: boolean;
  wicket_type: string | null;
  dismissed: string | null;
  commentary: string | null;
  created_at: Date | string;
}

/**
 * Postgres returns BIGINT as strings via `pg`. Always coerce `seq` to an integer
 * so every REST response and WS frame satisfies `{"type":"ball","seq":<int>,...}`.
 */
export function mapBallRow(row: RawBallRow): BallRecord {
  return {
    match_id: row.match_id,
    seq: Number(row.seq),
    game: Number(row.game),
    innings: Number(row.innings) as 1 | 2,
    over: Number(row.over),
    ball_in_over: Number(row.ball_in_over),
    legal: Boolean(row.legal),
    batter: row.batter,
    bowler: row.bowler,
    runs_bat: Number(row.runs_bat),
    extras: Number(row.extras),
    extra_type: row.extra_type ?? null,
    wicket: Boolean(row.wicket),
    wicket_type: row.wicket_type ?? null,
    dismissed: row.dismissed ?? null,
    commentary: row.commentary ?? null,
    created_at: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  };
}

export async function getBallsSince(
  db: Db | DbClient,
  matchId: string,
  sinceSeq: number
): Promise<BallRecord[]> {
  const res = await db.query<RawBallRow>(
    `SELECT match_id, seq, game, innings, over, ball_in_over, legal, batter, bowler,
            runs_bat, extras, extra_type, wicket, wicket_type, dismissed, commentary, created_at
     FROM balls
     WHERE match_id = $1 AND seq > $2
     ORDER BY seq ASC`,
    [matchId, sinceSeq]
  );
  return res.rows.map(mapBallRow);
}

export async function getBallsForGame(
  db: Db | DbClient,
  matchId: string,
  game: number
): Promise<BallRecord[]> {
  const res = await db.query<RawBallRow>(
    `SELECT match_id, seq, game, innings, over, ball_in_over, legal, batter, bowler,
            runs_bat, extras, extra_type, wicket, wicket_type, dismissed, commentary, created_at
     FROM balls
     WHERE match_id = $1 AND game = $2
     ORDER BY seq ASC`,
    [matchId, game]
  );
  return res.rows.map(mapBallRow);
}

export async function getLatestBall(db: Db | DbClient, matchId: string): Promise<BallRecord | null> {
  const res = await db.query<RawBallRow>(
    `SELECT match_id, seq, game, innings, over, ball_in_over, legal, batter, bowler,
            runs_bat, extras, extra_type, wicket, wicket_type, dismissed, commentary, created_at
     FROM balls
     WHERE match_id = $1
     ORDER BY seq DESC
     LIMIT 1`,
    [matchId]
  );
  return res.rows[0] ? mapBallRow(res.rows[0]) : null;
}

export async function updateBallCommentary(
  db: Db,
  matchId: string,
  seq: number,
  commentary: string
): Promise<void> {
  await db.query(
    `UPDATE balls SET commentary = $3 WHERE match_id = $1 AND seq = $2`,
    [matchId, seq, commentary]
  );
}
