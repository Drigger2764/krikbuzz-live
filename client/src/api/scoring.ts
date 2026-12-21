import type {
  BallRecord,
  BatterStats,
  BowlerStats,
  FallOfWicket,
  InningsScore,
  MatchScoreSnapshot,
  OverSummary,
  Partnership,
} from './types';

const TOTAL_OVERS = 20;
const MAX_LEGAL_BALLS = 120;
const MAX_WICKETS = 10;

export function formatOvers(legalBalls: number): string {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

function round2(n: number): number {
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

function getPhase(legalBalls: number): 'powerplay' | 'middle' | 'death' {
  const o = Math.floor(legalBalls / 6);
  if (o < 6) return 'powerplay';
  if (o < 16) return 'middle';
  return 'death';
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

  const batterMap = new Map<string, BatterStats & { order: number }>();
  const bowlerMap = new Map<string, BowlerStats & { order: number }>();
  const overMap = new Map<number, OverSummary>();
  const fallOfWickets: FallOfWicket[] = [];
  let pRuns = 0;
  let pBalls = 0;
  let activePair: string[] = [];

  const getBatter = (name: string) => {
    let b = batterMap.get(name);
    if (!b) {
      b = { name, runs: 0, balls: 0, fours: 0, sixes: 0, strikeRate: 0, out: false, dismissal: null, order: batterMap.size };
      batterMap.set(name, b);
    }
    return b;
  };
  const getBowler = (name: string) => {
    let bw = bowlerMap.get(name);
    if (!bw) {
      bw = { name, legalBalls: 0, overs: '0.0', runs: 0, wickets: 0, economy: 0, wides: 0, noBalls: 0, order: bowlerMap.size };
      bowlerMap.set(name, bw);
    }
    return bw;
  };

  for (const ball of balls) {
    const total = ball.runs_bat + ball.extras;
    runs += total;
    pRuns += total;
    if (ball.legal) {
      legalBalls += 1;
      pBalls += 1;
    }
    if (ball.extras > 0) {
      extras.total += ball.extras;
      if (ball.extra_type === 'wide') extras.wides += ball.extras;
      else if (ball.extra_type === 'noball') extras.noBalls += ball.extras;
      else if (ball.extra_type === 'bye') extras.byes += ball.extras;
      else if (ball.extra_type === 'legbye') extras.legByes += ball.extras;
    }

    const bat = getBatter(ball.batter);
    if (!activePair.includes(ball.batter)) {
      if (activePair.length < 2) activePair.push(ball.batter);
      else activePair[1] = ball.batter;
    }
    if (ball.extra_type !== 'wide') bat.balls += 1;
    bat.runs += ball.runs_bat;
    if (ball.runs_bat === 4 && ball.extra_type !== 'bye' && ball.extra_type !== 'legbye') {
      bat.fours += 1;
      fours += 1;
    } else if (ball.runs_bat === 6 && ball.extra_type !== 'bye' && ball.extra_type !== 'legbye') {
      bat.sixes += 1;
      sixes += 1;
    }

    const bw = getBowler(ball.bowler);
    if (ball.legal) bw.legalBalls += 1;
    if (ball.extra_type === 'wide') {
      bw.wides += ball.extras;
      bw.runs += ball.runs_bat + ball.extras;
    } else if (ball.extra_type === 'noball') {
      bw.noBalls += 1;
      bw.runs += ball.runs_bat + ball.extras;
    } else if (ball.extra_type !== 'bye' && ball.extra_type !== 'legbye') {
      bw.runs += ball.runs_bat;
    }

    let ov = overMap.get(ball.over);
    if (!ov) {
      ov = { innings, over: ball.over, runs: 0, wickets: 0, legalBalls: 0, cumulativeRuns: 0, cumulativeWickets: 0, balls: [], bowler: ball.bowler };
      overMap.set(ball.over, ov);
    }
    ov.runs += total;
    if (ball.legal) ov.legalBalls += 1;
    ov.balls.push(ball);

    if (ball.wicket) {
      wickets += 1;
      ov.wickets += 1;
      const outName = ball.dismissed || ball.batter;
      const outBat = getBatter(outName);
      outBat.out = true;
      const wType = ball.wicket_type || 'out';
      outBat.dismissal = wType === 'run out' ? `run out (${ball.bowler})` : `${wType} b ${ball.bowler}`;
      if (wType !== 'run out') bw.wickets += 1;
      fallOfWickets.push({ wicketNumber: wickets, runs, overs: formatOvers(legalBalls), batter: outName, dismissal: outBat.dismissal, seq: ball.seq });
      activePair = activePair.filter((n) => n !== outName);
      pRuns = 0;
      pBalls = 0;
    }

    ov.cumulativeRuns = runs;
    ov.cumulativeWickets = wickets;
  }

  const batters: BatterStats[] = Array.from(batterMap.values())
    .sort((a, b) => a.order - b.order)
    .map(({ order: _o, ...b }) => ({ ...b, strikeRate: b.balls > 0 ? round2((b.runs / b.balls) * 100) : 0 }));
  const bowlers: BowlerStats[] = Array.from(bowlerMap.values())
    .sort((a, b) => a.order - b.order)
    .map(({ order: _o, ...bw }) => ({ ...bw, overs: formatOvers(bw.legalBalls), economy: bw.legalBalls > 0 ? round2(bw.runs / (bw.legalBalls / 6)) : 0 }));
  const overSummaries = Array.from(overMap.values()).sort((a, b) => a.over - b.over);
  const runRate = legalBalls > 0 ? round2(runs / (legalBalls / 6)) : 0;
  const completed = wickets >= MAX_WICKETS || legalBalls >= MAX_LEGAL_BALLS || (target !== null && runs >= target);

  let currentPartnership: Partnership | null = null;
  if (balls.length > 0 && !completed) {
    const notOut = batters.filter((b) => !b.out).slice(-2);
    currentPartnership = {
      batterA: activePair[0] || notOut[0]?.name || balls[balls.length - 1].batter,
      batterB: activePair[1] || notOut[1]?.name || '',
      runs: pRuns,
      balls: pBalls,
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

export function computeClientScore(
  balls: BallRecord[],
  teamA: string,
  teamB: string,
  gameOverride?: number
): MatchScoreSnapshot {
  const ordered = [...balls].sort((a, b) => a.seq - b.seq);
  const game = gameOverride ?? (ordered.length > 0 ? ordered[ordered.length - 1].game : 1);
  const inn1Balls = ordered.filter((b) => b.innings === 1);
  const inn2Balls = ordered.filter((b) => b.innings === 2);

  const innings1 = buildInnings(1, teamA, teamB, inn1Balls, null);
  const target = innings1.completed ? innings1.runs + 1 : null;
  const innings2 = inn2Balls.length > 0 || innings1.completed ? buildInnings(2, teamB, teamA, inn2Balls, target) : null;
  const currentInnings: 1 | 2 = innings2 ? 2 : 1;
  const active = innings2 ?? innings1;
  const activeBalls = currentInnings === 2 ? inn2Balls : inn1Balls;

  const runsNeeded = currentInnings === 2 && target !== null ? Math.max(0, target - active.runs) : null;
  const ballsRemaining = currentInnings === 2 ? Math.max(0, MAX_LEGAL_BALLS - active.legalBalls) : null;
  const requiredRate =
    currentInnings === 2 && runsNeeded !== null && ballsRemaining !== null
      ? runsNeeded === 0 ? 0 : ballsRemaining > 0 ? round2(runsNeeded / (ballsRemaining / 6)) : null
      : null;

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

  const notOut = active.batters.filter((b) => !b.out);
  const lastBall = activeBalls[activeBalls.length - 1];
  let striker: BatterStats | null = null;
  let nonStriker: BatterStats | null = null;
  if (!active.completed && notOut.length > 0) {
    const lastBat = lastBall ? notOut.find((b) => b.name === lastBall.batter) : notOut[0];
    striker = lastBat ? { ...lastBat, onStrike: true } : { ...notOut[0], onStrike: true };
    const other = notOut.find((b) => b.name !== striker?.name);
    nonStriker = other ? { ...other, onStrike: false } : null;
  }

  const currentBowler = lastBall ? active.bowlers.find((bw) => bw.name === lastBall.bowler) ?? null : null;

  let resultText: string | null = null;
  let gameComplete = false;
  if (innings2 && innings2.completed && target !== null) {
    gameComplete = true;
    if (innings2.runs >= target) {
      const left = Math.max(0, MAX_WICKETS - innings2.wickets);
      resultText = `${teamB} won by ${left} ${left === 1 ? 'wicket' : 'wickets'}`;
    } else if (innings2.runs === innings1.runs) {
      resultText = 'Match tied';
    } else {
      const margin = innings1.runs - innings2.runs;
      resultText = `${teamA} won by ${margin} ${margin === 1 ? 'run' : 'runs'}`;
    }
  }

  let statusText = `${teamA} innings`;
  if (gameComplete && resultText) statusText = resultText;
  else if (currentInnings === 2 && target !== null && runsNeeded !== null && ballsRemaining !== null) {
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

export function getTeamAbbr(name: string): string {
  const map: Record<string, string> = {
    'Mumbai Mariners': 'MUM',
    'Bengaluru Strikers': 'BLR',
    'Chennai Kingsmen': 'CHN',
    'Kolkata Knightsmen': 'KOL',
    'Jaipur Royals': 'JAI',
    'Hyderabad Sunrisers': 'HYD',
  };
  return map[name] ?? name.slice(0, 3).toUpperCase();
}

export function getBallChipLabel(b: BallRecord): string {
  if (b.wicket) return 'W';
  if (b.extra_type === 'wide') return b.extras > 1 ? `${b.extras}Wd` : 'Wd';
  if (b.extra_type === 'noball') return b.runs_bat > 0 ? `${b.runs_bat}+Nb` : 'Nb';
  if (b.extra_type === 'bye') return `${b.extras}B`;
  if (b.extra_type === 'legbye') return `${b.extras}Lb`;
  return String(b.runs_bat);
}

export function getBallChipKind(b: BallRecord): 'wicket' | 'six' | 'four' | 'extra' | 'dot' | 'run' {
  if (b.wicket) return 'wicket';
  if (b.extra_type === 'wide' || b.extra_type === 'noball' || b.extra_type === 'bye' || b.extra_type === 'legbye') {
    return 'extra';
  }
  if (b.runs_bat === 6) return 'six';
  if (b.runs_bat === 4) return 'four';
  if (b.runs_bat === 0) return 'dot';
  return 'run';
}
