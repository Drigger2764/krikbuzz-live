import { describe, expect, it } from 'vitest';
import { computeScore, formatOvers } from '../server/cricket/scoring.js';
import type { BallRecord } from '../server/types.js';

function makeBall(overrides: Partial<BallRecord> & { seq: number }): BallRecord {
  return {
    match_id: 'demo',
    game: 1,
    innings: 1,
    over: 1,
    ball_in_over: 1,
    legal: true,
    batter: 'Aarav Kulkarni',
    bowler: 'Imran Qureshi',
    runs_bat: 0,
    extras: 0,
    extra_type: null,
    wicket: false,
    wicket_type: null,
    dismissed: null,
    commentary: null,
    created_at: new Date().toISOString(),
    ...overrides,
  };
}

describe('computeScore', () => {
  it('handles empty ball list with zero-guarded run rate', () => {
    const snap = computeScore([], 'Team A', 'Team B', 1);
    expect(snap.active.runs).toBe(0);
    expect(snap.active.wickets).toBe(0);
    expect(snap.active.overs).toBe('0.0');
    expect(snap.active.runRate).toBe(0);
    expect(snap.target).toBeNull();
    expect(snap.currentOverNumber).toBe(1);
  });

  it('counts wides and no-balls as extras, NOT legal balls, and computes exact run rate', () => {
    const balls: BallRecord[] = [
      makeBall({ seq: 1, ball_in_over: 1, runs_bat: 4 }),
      makeBall({ seq: 2, ball_in_over: 1, legal: false, extra_type: 'wide', extras: 1 }),
      makeBall({ seq: 3, ball_in_over: 2, runs_bat: 6 }),
      makeBall({ seq: 4, ball_in_over: 2, legal: false, extra_type: 'noball', extras: 1, runs_bat: 2 }),
      makeBall({ seq: 5, ball_in_over: 3, runs_bat: 0, wicket: true, wicket_type: 'bowled', dismissed: 'Aarav Kulkarni' }),
    ];
    const snap = computeScore(balls, 'Team A', 'Team B');
    // Runs = 4 + 1 + 6 + (1+2) + 0 = 14; legal balls = 3 => 0.3 overs; RR = 14 / 0.5 = 28
    expect(snap.active.runs).toBe(14);
    expect(snap.active.extras.total).toBe(2);
    expect(snap.active.extras.wides).toBe(1);
    expect(snap.active.extras.noBalls).toBe(1);
    expect(snap.active.legalBalls).toBe(3);
    expect(snap.active.overs).toBe('0.3');
    expect(snap.active.runRate).toBe(28);
    expect(snap.active.fours).toBe(1);
    expect(snap.active.sixes).toBe(1);
    expect(snap.active.wickets).toBe(1);

    const aarav = snap.active.batters.find((b) => b.name === 'Aarav Kulkarni');
    // Wide does not count as ball faced, noball does => 4 balls faced
    expect(aarav?.balls).toBe(4);
    expect(aarav?.runs).toBe(12);
    expect(aarav?.out).toBe(true);

    const imran = snap.active.bowlers.find((bw) => bw.name === 'Imran Qureshi');
    expect(imran?.wickets).toBe(1);
    expect(imran?.runs).toBe(14);
    expect(imran?.wides).toBe(1);
    expect(imran?.noBalls).toBe(1);
  });

  it('does not charge byes/legbyes to bowler or credit run outs to bowler', () => {
    const balls: BallRecord[] = [
      makeBall({ seq: 1, ball_in_over: 1, extra_type: 'bye', extras: 2 }),
      makeBall({ seq: 2, ball_in_over: 2, extra_type: 'legbye', extras: 1 }),
      makeBall({ seq: 3, ball_in_over: 3, wicket: true, wicket_type: 'run out', dismissed: 'Aarav Kulkarni' }),
    ];
    const snap = computeScore(balls);
    expect(snap.active.runs).toBe(3);
    expect(snap.active.wickets).toBe(1);
    const bowler = snap.active.bowlers[0];
    expect(bowler.runs).toBe(0);
    expect(bowler.wickets).toBe(0);
  });

  it('computes 2nd innings target, required rate, and win result text', () => {
    const inn1: BallRecord[] = [];
    for (let i = 1; i <= 120; i++) {
      const over = Math.floor((i - 1) / 6) + 1;
      const bio = ((i - 1) % 6) + 1;
      inn1.push(makeBall({ seq: i, innings: 1, over, ball_in_over: bio, runs_bat: i % 6 === 0 ? 4 : 1 }));
    }
    // 100 singles + 20 fours = 180 runs -> target 181
    const inn2: BallRecord[] = [
      makeBall({ seq: 121, innings: 2, over: 1, ball_in_over: 1, batter: 'Karthik Gowda', bowler: 'Sameer Khan', runs_bat: 6 }),
      makeBall({ seq: 122, innings: 2, over: 1, ball_in_over: 2, batter: 'Karthik Gowda', bowler: 'Sameer Khan', runs_bat: 4 }),
    ];
    const snap = computeScore([...inn1, ...inn2], 'Team A', 'Team B');
    expect(snap.innings1.completed).toBe(true);
    expect(snap.innings1.runs).toBe(180);
    expect(snap.target).toBe(181);
    expect(snap.currentInnings).toBe(2);
    expect(snap.runsNeeded).toBe(171);
    expect(snap.ballsRemaining).toBe(118);
    expect(snap.requiredRate).toBeCloseTo(171 / (118 / 6), 1);

    // Chasing down after 100 wkts? Test all-out result text.
    const allOutInn2: BallRecord[] = Array.from({ length: 10 }, (_, idx) =>
      makeBall({
        seq: 121 + idx,
        innings: 2,
        over: Math.floor(idx / 6) + 1,
        ball_in_over: (idx % 6) + 1,
        batter: `B${idx}`,
        bowler: 'Sameer Khan',
        wicket: true,
        wicket_type: 'caught',
        dismissed: `B${idx}`,
      })
    );
    const ended = computeScore([...inn1, ...allOutInn2], 'Team A', 'Team B');
    expect(ended.gameComplete).toBe(true);
    expect(ended.resultText).toBe('Team A won by 180 runs');
  });

  it('formats overs accurately', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(5)).toBe('0.5');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(119)).toBe('19.5');
    expect(formatOvers(120)).toBe('20.0');
  });
});
