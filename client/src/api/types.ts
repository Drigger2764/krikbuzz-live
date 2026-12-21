export type UserRole = 'fan' | 'admin';

export interface PublicUser {
  id: number;
  email: string;
  name: string;
  role: UserRole;
}

export type MatchStatus = 'live' | 'upcoming' | 'completed';

export interface MatchSummary {
  id: string;
  team_a: string;
  team_b: string;
  status: MatchStatus;
  current_game: number;
  viewers: number;
  score: {
    innings: 1 | 2;
    battingTeam: string;
    runs: number;
    wickets: number;
    overs: string;
    runRate: number;
    statusText: string;
    resultText: string | null;
  };
}

export type ExtraType = 'wide' | 'noball' | 'bye' | 'legbye' | null;

export interface BallRecord {
  match_id: string;
  seq: number;
  game: number;
  innings: 1 | 2;
  over: number;
  ball_in_over: number;
  legal: boolean;
  batter: string;
  bowler: string;
  runs_bat: number;
  extras: number;
  extra_type: ExtraType;
  wicket: boolean;
  wicket_type: string | null;
  dismissed: string | null;
  commentary: string | null;
  created_at: string;
}

export interface BatterStats {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  out: boolean;
  dismissal: string | null;
  onStrike?: boolean;
}

export interface BowlerStats {
  name: string;
  legalBalls: number;
  overs: string;
  runs: number;
  wickets: number;
  economy: number;
  wides: number;
  noBalls: number;
}

export interface OverSummary {
  innings: 1 | 2;
  over: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  cumulativeRuns: number;
  cumulativeWickets: number;
  balls: BallRecord[];
  bowler: string;
}

export interface FallOfWicket {
  wicketNumber: number;
  runs: number;
  overs: string;
  batter: string;
  dismissal: string;
  seq: number;
}

export interface Partnership {
  batterA: string;
  batterB: string;
  runs: number;
  balls: number;
}

export interface InningsScore {
  innings: 1 | 2;
  battingTeam: string;
  bowlingTeam: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  runRate: number;
  extras: {
    total: number;
    wides: number;
    noBalls: number;
    byes: number;
    legByes: number;
  };
  fours: number;
  sixes: number;
  batters: BatterStats[];
  bowlers: BowlerStats[];
  overSummaries: OverSummary[];
  fallOfWickets: FallOfWicket[];
  currentPartnership: Partnership | null;
  completed: boolean;
}

export interface MatchScoreSnapshot {
  game: number;
  currentInnings: 1 | 2;
  innings1: InningsScore;
  innings2: InningsScore | null;
  active: InningsScore;
  target: number | null;
  runsNeeded: number | null;
  ballsRemaining: number | null;
  requiredRate: number | null;
  currentOverBalls: BallRecord[];
  currentOverNumber: number;
  striker: BatterStats | null;
  nonStriker: BatterStats | null;
  currentBowler: BowlerStats | null;
  resultText: string | null;
  phase: 'powerplay' | 'middle' | 'death';
  statusText: string;
  gameComplete: boolean;
}

export type PredictionBucket = '0-5' | '6-10' | '11+';

export interface PredictionRow {
  id: number;
  match_id: string;
  user_id: number;
  game: number;
  innings: number;
  over: number;
  bucket: PredictionBucket;
  points: number;
  scored: boolean;
}

export interface LeaderboardEntry {
  userId: number;
  name: string;
  points: number;
  hits: number;
  nears: number;
  totalPredictions: number;
  rank: number;
}

export interface ChatMessageRecord {
  id: number;
  match_id: string;
  user_id: number;
  user_name: string;
  text: string;
  created_at: string;
  // Client-only optimistic state
  clientState?: 'sending' | 'delivered' | 'blocked';
  blockReason?: string;
}

export interface InningsSummaryItem {
  innings: number;
  text: string;
}

export interface MatchDetailResponse {
  match: {
    id: string;
    team_a: string;
    team_b: string;
    status: MatchStatus;
    current_game: number;
  };
  snapshot: MatchScoreSnapshot;
  summaries: InningsSummaryItem[];
  simRunning: boolean;
  viewers: number;
}

export type WsEvent =
  | ({ type: 'ball'; seq: number } & Omit<BallRecord, 'seq'>)
  | { type: 'commentary'; matchId: string; seq: number; game: number; commentary: string }
  | { type: 'chat'; matchId: string; message: ChatMessageRecord }
  | { type: 'leaderboard'; matchId: string; game: number; innings: number; over: number; entries: LeaderboardEntry[]; deltas: Record<number, number> }
  | { type: 'prediction_open'; matchId: string; game: number; innings: number; over: number }
  | { type: 'prediction_locked'; matchId: string; game: number; innings: number; over: number }
  | { type: 'innings_summary'; matchId: string; game: number; innings: number; text: string }
  | { type: 'presence'; matchId: string; viewers: number };

export type ConnectionState = 'live' | 'reconnecting' | 'offline';
