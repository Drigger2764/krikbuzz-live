import type {
  BallRecord,
  BatterStats,
  BowlerStats,
  FallOfWicket,
  InningsScore,
  MatchScoreSnapshot,
  OverSummary,
  Partnership,
} from '../types.js';

export const TOTAL_OVERS = 20;
export const MAX_LEGAL_BALLS = TOTAL_OVERS * 6;
export const MAX_WICKETS = 10;

export function formatOvers(legalBalls: number): string {
  const completed = Math.floor(legalBalls / 6);
  const rem = legalBalls % 6;
  return `${completed}.${rem}`;
}

export function round2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 100) / 100;
}

export function getPhase(legalBalls: number): 'powerplay' | 'middle' | 'death' {
  const completedOvers = Math.floor(legalBalls / 6);
  if (completedOvers < 6) return 'powerplay';
  if (completedOvers < 16) return 'middle';
  return 'death';
}

interface InternalBatter extends BatterStats {
  order: number;
}

interface InternalBowler extends BowlerStats {
  order: number;
}

function buildInnings(
  innings: 1 | 2,
  battingTeam: string,
  bowlingTeam: string,
  balls: BallRecord[],
  target: number | null
): InningsScore {
  let runs = 0;
  let wickets = 0;
  let legalBalls = 0;
  let fours = 0;
  let sixes = 0;
  const extras = { total: 0, wides: 0, noBalls: 0, byes: 0, legByes: 0 };

  const batterMap = new Map<string, InternalBatter>();
  const bowlerMap = new Map<string, InternalBowler>();
  const overMap = new Map<number, OverSummary>();
  const fallOfWickets: FallOfWicket[] = [];

  let partnershipRuns = 0;
  let partnershipBalls = 0;
  let activePair: string[] = [];

  const getBatter = (name: string): InternalBatter => {
    let b = batterMap.get(name);
    if (!b) {
      b = {
        name,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        out: false,
        dismissal: null,
        order: batterMap.size,
      };
      batterMap.set(name, b);
    }
    return b;
  };

  const getBowler = (name: string): InternalBowler => {
    let bw = bowlerMap.get(name);
    if (!bw) {
      bw = {
        name,
        legalBalls: 0,
        overs: '0.0',
        runs: 0,
        wickets: 0,
        economy: 0,
        wides: 0,
        noBalls: 0,
        order: bowlerMap.size,
      };
      bowlerMap.set(name, bw);
    }
    return bw;
  };

  for (const ball of balls) {
    const ballTotalRuns = ball.runs_bat + ball.extras;
    runs += ballTotalRuns;
    partnershipRuns += ballTotalRuns;

    if (ball.legal) {
      legalBalls += 1;
      partnershipBalls += 1;
    }

    if (ball.extras > 0) {
      extras.total += ball.extras;
      if (ball.extra_type === 'wide') extras.wides += ball.extras;
      else if (ball.extra_type === 'noball') extras.noBalls += ball.extras;
      else if (ball.extra_type === 'bye') extras.byes += ball.extras;
      else if (ball.extra_type === 'legbye') extras.legByes += ball.extras;
    }

    const batter = getBatter(ball.batter);
    if (!activePair.includes(ball.batter)) {
      if (activePair.length < 2) activePair.push(ball.batter);
      else activePair[1] = ball.batter;
    }
    // Wides are not charged as a ball faced by the batter; byes/legbyes/noballs/legal balls are.
    if (ball.extra_type !== 'wide') {
      batter.balls += 1;
    }
    batter.runs += ball.runs_bat;
    if (ball.runs_bat === 4 && ball.extra_type !== 'bye' && ball.extra_type !== 'legbye') {
      batter.fours += 1;
      fours += 1;
    } else if (ball.runs_bat === 6 && ball.extra_type !== 'bye' && ball.extra_type !== 'legbye') {
      batter.sixes += 1;
      sixes += 1;
    }

    const bowler = getBowler(ball.bowler);
    if (ball.legal) {
      bowler.legalBalls += 1;
    }
    if (ball.extra_type === 'wide') {
      bowler.wides += ball.extras;
      bowler.runs += ball.runs_bat + ball.extras;
    } else if (ball.extra_type === 'noball') {
      bowler.noBalls += 1;
      bowler.runs += ball.runs_bat + ball.extras;
    } else if (ball.extra_type === 'bye' || ball.extra_type === 'legbye') {
      // Byes and leg byes do not count against the bowler.
    } else {
      bowler.runs += ball.runs_bat;
    }

    let overEntry = overMap.get(ball.over);
    if (!overEntry) {
      overEntry = {
        innings,
        over: ball.over,
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        cumulativeRuns: 0,
        cumulativeWickets: 0,
        balls: [],
        bowler: ball.bowler,
      };
      overMap.set(ball.over, overEntry);
    }
    overEntry.runs += ballTotalRuns;
    if (ball.legal) overEntry.legalBalls += 1;
    overEntry.balls.push(ball);

    if (ball.wicket) {
      wickets += 1;
      overEntry.wickets += 1;
      const dismissedName = ball.dismissed || ball.batter;
      const dismissedBatter = getBatter(dismissedName);
      dismissedBatter.out = true;
      const wType = ball.wicket_type || 'out';
      dismissedBatter.dismissal =
        wType === 'run out' ? `run out (${ball.bowler})` : `${wType} b ${ball.bowler}`;
      if (wType !== 'run out') {
        bowler.wickets += 1;
      }
      fallOfWickets.push({
        wicketNumber: wickets,
        runs,
        overs: formatOvers(legalBalls),
        batter: dismissedName,
        dismissal: dismissedBatter.dismissal,
        seq: ball.seq,
      });
      activePair = activePair.filter((n) => n !== dismissedName);
      partnershipRuns = 0;
      partnershipBalls = 0;
    }

    overEntry.cumulativeRuns = runs;
    overEntry.cumulativeWickets = wickets;
  }

  const batters: BatterStats[] = Array.from(batterMap.values())
    .sort((a, b) => a.order - b.order)
    .map(({ order: _order, ...b }) => ({
      ...b,
      strikeRate: b.balls > 0 ? round2((b.runs / b.balls) * 100) : 0,
    }));

  const bowlers: BowlerStats[] = Array.from(bowlerMap.values())
    .sort((a, b) => a.order - b.order)
    .map(({ order: _order, ...bw }) => ({
      ...bw,
      overs: formatOvers(bw.legalBalls),
      economy: bw.legalBalls > 0 ? round2(bw.runs / (bw.legalBalls / 6)) : 0,
    }));

  const overSummaries = Array.from(overMap.values()).sort((a, b) => a.over - b.over);

  const runRate = legalBalls > 0 ? round2(runs / (legalBalls / 6)) : 0;
  const chased = target !== null && runs >= target;
  const completed = wickets >= MAX_WICKETS || legalBalls >= MAX_LEGAL_BALLS || chased;

  let currentPartnership: Partnership | null = null;
  if (balls.length > 0 && !completed) {
    const notOut = batters.filter((b) => !b.out).slice(-2);
    const batterA = activePair[0] || notOut[0]?.name || balls[balls.length - 1].batter;
    const batterB = activePair[1] || notOut[1]?.name || '';
    currentPartnership = {
      batterA,
      batterB,
      runs: partnershipRuns,
      balls: partnershipBalls,
    };
  }

  return {
    innings,
    battingTeam,
    bowlingTeam,
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate,
    extras,
    fours,
    sixes,
    batters,
    bowlers,
    overSummaries,
    fallOfWickets,
    currentPartnership,
    completed,
  };
}

/**
 * Pure scoring function (M2). Derives every scoreboard figure strictly from the
 * ordered list of balls for a single game.
 */
export function computeScore(
  balls: BallRecord[],
  teamA = 'Mumbai Mariners',
  teamB = 'Bengaluru Strikers',
  gameOverride?: number
): MatchScoreSnapshot {
  const ordered = [...balls].sort((a, b) => a.seq - b.seq);
  const game = gameOverride ?? (ordered.length > 0 ? ordered[ordered.length - 1].game : 1);

  const inn1Balls = ordered.filter((b) => b.innings === 1);
  const inn2Balls = ordered.filter((b) => b.innings === 2);

  const innings1 = buildInnings(1, teamA, teamB, inn1Balls, null);
  const target = innings1.completed ? innings1.runs + 1 : null;
  const innings2 =
    inn2Balls.length > 0 || innings1.completed
      ? buildInnings(2, teamB, teamA, inn2Balls, target)
      : null;

  const currentInnings: 1 | 2 = innings2 ? 2 : 1;
  const active = innings2 ?? innings1;
  const activeBalls = currentInnings === 2 ? inn2Balls : inn1Balls;

  const runsNeeded =
    currentInnings === 2 && target !== null ? Math.max(0, target - active.runs) : null;
  const ballsRemaining =
    currentInnings === 2 ? Math.max(0, MAX_LEGAL_BALLS - active.legalBalls) : null;
  const requiredRate =
    currentInnings === 2 && runsNeeded !== null && ballsRemaining !== null
      ? runsNeeded === 0
        ? 0
        : ballsRemaining > 0
          ? round2(runsNeeded / (ballsRemaining / 6))
          : null
      : null;

  // Current over chips: show the in-progress over, or the just-completed over if between overs.
  let currentOverNumber = 1;
  let currentOverBalls: BallRecord[] = [];
  if (activeBalls.length > 0) {
    const lastOver = activeBalls[activeBalls.length - 1].over;
    const lastOverBalls = activeBalls.filter((b) => b.over === lastOver);
    const legalInLast = lastOverBalls.filter((b) => b.legal).length;
    if (legalInLast >= 6 && !active.completed) {
      currentOverNumber = Math.min(TOTAL_OVERS, lastOver + 1);
      currentOverBalls = [];
    } else {
      currentOverNumber = lastOver;
      currentOverBalls = lastOverBalls;
    }
  }

  // Approximate current crease batters from not-out list & last ball.
  const notOut = active.batters.filter((b) => !b.out);
  const lastBall = activeBalls[activeBalls.length - 1];
  let striker: BatterStats | null = null;
  let nonStriker: BatterStats | null = null;
  if (!active.completed && notOut.length > 0) {
    const lastBatter = lastBall
      ? notOut.find((b) => b.name === lastBall.batter)
      : notOut[0];
    striker = lastBatter ? { ...lastBatter, onStrike: true } : { ...notOut[0], onStrike: true };
    const other = notOut.find((b) => b.name !== striker?.name);
    nonStriker = other ? { ...other, onStrike: false } : null;
  }

  const currentBowler = lastBall
    ? active.bowlers.find((bw) => bw.name === lastBall.bowler) ?? null
    : null;

  let resultText: string | null = null;
  let gameComplete = false;
  if (innings2 && innings2.completed && target !== null) {
    gameComplete = true;
    if (innings2.runs >= target) {
      const wktsLeft = Math.max(0, MAX_WICKETS - innings2.wickets);
      resultText = `${teamB} won by ${wktsLeft} ${wktsLeft === 1 ? 'wicket' : 'wickets'}`;
    } else if (innings2.runs === innings1.runs) {
      resultText = 'Match tied';
    } else {
      const margin = innings1.runs - innings2.runs;
      resultText = `${teamA} won by ${margin} ${margin === 1 ? 'run' : 'runs'}`;
    }
  }

  let statusText = `${teamA} innings`;
  if (gameComplete && resultText) {
    statusText = resultText;
  } else if (currentInnings === 2 && target !== null && runsNeeded !== null && ballsRemaining !== null) {
    statusText = `${teamB} need ${runsNeeded} off ${ballsRemaining} balls`;
  } else if (innings1.completed && !inn2Balls.length) {
    statusText = `Innings break — ${teamB} need ${target}`;
  }

  return {
    game,
    currentInnings,
    innings1,
    innings2,
    active,
    target,
    runsNeeded,
    ballsRemaining,
    requiredRate,
    currentOverBalls,
    currentOverNumber,
    striker,
    nonStriker,
    currentBowler,
    resultText,
    phase: getPhase(active.legalBalls),
    statusText,
    gameComplete,
  };
}
