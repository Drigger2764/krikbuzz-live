import { hashPassword } from '../auth/auth.js';
import type { Db } from './index.js';
import { MATCH_SQUADS } from '../cricket/teams.js';

export async function seedDatabase(
  db: Db,
  adminEmail: string,
  adminPassword: string
): Promise<void> {
  // Seed admin idempotently from environment.
  const normalizedEmail = adminEmail.toLowerCase();
  const existingAdmin = await db.query<{ id: number }>(
    `SELECT id FROM users WHERE email = $1`,
    [normalizedEmail]
  );
  if (existingAdmin.rows.length === 0) {
    const hash = await hashPassword(adminPassword);
    await db.query(
      `INSERT INTO users (email, name, password_hash, role) VALUES ($1, $2, $3, 'admin')`,
      [normalizedEmail, 'Match Admin', hash]
    );
  }

  // Seed 'demo' live match plus 2 static upcoming/completed matches.
  const matches: Array<{ id: string; teamA: string; teamB: string; status: 'live' | 'upcoming' | 'completed' }> = [
    {
      id: 'demo',
      teamA: MATCH_SQUADS.demo.teamA.name,
      teamB: MATCH_SQUADS.demo.teamB.name,
      status: 'live',
    },
    {
      id: 'upcoming-01',
      teamA: MATCH_SQUADS['upcoming-01'].teamA.name,
      teamB: MATCH_SQUADS['upcoming-01'].teamB.name,
      status: 'upcoming',
    },
    {
      id: 'completed-01',
      teamA: MATCH_SQUADS['completed-01'].teamA.name,
      teamB: MATCH_SQUADS['completed-01'].teamB.name,
      status: 'completed',
    },
  ];

  for (const m of matches) {
    await db.query(
      `INSERT INTO matches (id, team_a, team_b, status, current_game)
       VALUES ($1, $2, $3, $4, 1)
       ON CONFLICT (id) DO NOTHING`,
      [m.id, m.teamA, m.teamB, m.status]
    );
  }

  // Give completed-01 a deterministic final innings ball set only if empty, so its scorecard is real DB data.
  const compCount = await db.query<{ cnt: string | number }>(
    `SELECT COUNT(*) AS cnt FROM balls WHERE match_id = 'completed-01'`
  );
  if (Number(compCount.rows[0]?.cnt ?? 0) === 0) {
    const jSquad = MATCH_SQUADS['completed-01'].teamA;
    const hSquad = MATCH_SQUADS['completed-01'].teamB;
    let seq = 1;
    // Quick 2-over exhibition super-finish stored as completed real DB records
    const inn1Runs = [1, 4, 0, 6, 2, 1, 0, 4, 4, 1, 6, 2];
    for (let i = 0; i < inn1Runs.length; i++) {
      const over = Math.floor(i / 6) + 1;
      const ballInOver = (i % 6) + 1;
      await db.query(
        `INSERT INTO balls (match_id, seq, game, innings, over, ball_in_over, legal, batter, bowler, runs_bat, extras, extra_type, wicket, commentary)
         VALUES ($1,$2,1,1,$3,$4,true,$5,$6,$7,0,null,$8,$9)`,
        [
          'completed-01',
          seq++,
          over,
          ballInOver,
          jSquad.players[i % 2],
          hSquad.bowlers[over - 1],
          inn1Runs[i],
          i === 6,
          i === 6 ? 'Knocked over on the crease, big breakthrough.' : `Scored ${inn1Runs[i]} run(s).`,
        ]
      );
    }
    const inn2Runs = [4, 2, 1, 6, 4, 0, 1, 4, 1, 2, 1, 6];
    for (let i = 0; i < inn2Runs.length; i++) {
      const over = Math.floor(i / 6) + 1;
      const ballInOver = (i % 6) + 1;
      await db.query(
        `INSERT INTO balls (match_id, seq, game, innings, over, ball_in_over, legal, batter, bowler, runs_bat, extras, extra_type, wicket, commentary)
         VALUES ($1,$2,1,2,$3,$4,true,$5,$6,$7,0,null,false,$8)`,
        [
          'completed-01',
          seq++,
          over,
          ballInOver,
          hSquad.players[i % 2],
          jSquad.bowlers[over - 1],
          inn2Runs[i],
          `Chasing hard: ${inn2Runs[i]} run(s).`,
        ]
      );
    }
  }
}
