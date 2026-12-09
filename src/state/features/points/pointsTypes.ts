// Player point system: rankings, breakdowns, Man of the Match and Player of the Month.
// Dates are server dates (UTC, no offset): read them with parseServerDate. Months are "yyyy-MM"
// in club time.

export interface IApiEnvelope<T> {
  timeStamp: number;
  statusCode: number;
  status: string;
  message: string;
  content: T;
}

/** One rule of the official point structure. */
export interface IPointRule {
  key: string;
  label: string;
  points: number;
  /** Part of the individual performance Man of the Match is decided on. */
  countsForMotm: boolean;
}

/** One rule's share of a player's points. */
export interface IPointBreakdownLine {
  key: string;
  label: string;
  unitPoints: number;
  countsForMotm: boolean;
  count: number;
  points: number;
  /** Why points differ from count times unit (a yellow covered by a red), when they do. */
  note: string | null;
}

export interface IRankingRow {
  /** 1..n, distinct: the order shown. */
  position: number;
  /** Shared by players level on every rule. */
  rank: number;
  /** Level with another player on every rule and not yet ordered by an admin. */
  tied: boolean;
  adminOrder: number | null;
  playerId: number | null;
  playerName: string;
  playingPosition: string | null;
  points: number;
  /** Null on frozen monthly snapshots. */
  individualPoints: number | null;
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  cleanSheets: number;
  goals: number;
  assists: number;
  hatTricks: number;
  penaltySaves: number;
  motmAwards: number;
  yellowCards: number;
  redCards: number;
  ownGoals: number;
}

export interface IRankings {
  scope: "ALL_TIME" | "MONTH";
  month: string | null;
  timeZone: string;
  matchesCounted: number;
  rows: IRankingRow[];
}

export interface IPeriodPointsSummary {
  points: number;
  individualPoints: number;
  matches: number;
  motmAwards: number;
  rank: number | null;
  tied: boolean;
  rankedPlayers: number;
  breakdown: IPointBreakdownLine[];
}

export type MatchResult = "WIN" | "DRAW" | "LOSS";

export interface IMatchPointsRow {
  matchId: number;
  matchDate: string;
  month: string;
  tournamentId: number | null;
  tournamentName: string | null;
  matchOrder: number | null;
  teamId: number;
  teamName: string;
  opponentName: string | null;
  teamScore: number;
  opponentScore: number;
  teamPenalties: number | null;
  opponentPenalties: number | null;
  result: MatchResult;
  motm: boolean;
  motmPoints: number;
  totalPoints: number;
  /** Only the rules that earned or cost something. */
  breakdown: IPointBreakdownLine[];
}

export interface IMonthPointsRow {
  month: string;
  points: number;
  matches: number;
  motmAwards: number;
}

export interface IAwardBadge {
  month: string;
  position: number;
  points: number;
}

export interface IPlayerPointsSummary {
  playerId: number;
  playerName: string;
  month: string;
  allTime: IPeriodPointsSummary;
  monthSummary: IPeriodPointsSummary;
  months: IMonthPointsRow[];
  matches: IMatchPointsRow[];
  awards: IAwardBadge[];
}

export type MotmStatus = "AUTO" | "TIE_PENDING" | "ADMIN_TIEBREAK" | "ADMIN_OVERRIDE" | "NO_CANDIDATES";
export type MotmDecidedBy =
  | "POINTS"
  | "GOALS"
  | "ASSISTS"
  | "HAT_TRICK"
  | "PENALTY_SAVES"
  | "SOLE_CANDIDATE"
  | "ADMIN";
export type MotmManualKind = "TIEBREAK" | "OVERRIDE";

export interface IMatchPlayerPoints {
  playerId: number;
  playerName: string;
  teamId: number;
  teamName: string;
  goals: number;
  assists: number;
  hatTricks: number;
  penaltySaves: number;
  yellowCards: number;
  redCards: number;
  ownGoals: number;
  won: boolean;
  drew: boolean;
  cleanSheet: boolean;
  motm: boolean;
  motmPoints: number;
  totalPoints: number;
  /** Place in the Man of the Match order, 1 = best. */
  motmRank: number;
  /** Level with the best on every rule, in a tie the scorer has to settle. */
  tied: boolean;
  breakdown: IPointBreakdownLine[];
}

export interface IMotmManualPick {
  playerId: number;
  playerName: string;
  kind: MotmManualKind;
  note: string | null;
  byId: number | null;
  byName: string;
  at: string | null;
}

export interface IMatchPoints {
  matchId: number;
  matchStatus: string;
  /** The match is not complete: worked out live, saved nowhere. */
  provisional: boolean;
  status: MotmStatus | null;
  decidedBy: MotmDecidedBy | null;
  explanation: string | null;
  motm: IMatchPlayerPoints | null;
  /** Who the rules alone name, to compare an override against. */
  autoWinnerId: number | null;
  tiedPlayerIds: number[];
  manual: IMotmManualPick | null;
  /** Everyone who took part, in Man of the Match order. */
  players: IMatchPlayerPoints[];
}

export type MonthlyAwardStatus = "DRAFT" | "NEEDS_DECISION" | "PUBLISHED";

export interface IMonthlyAward {
  month: string;
  status: MonthlyAwardStatus;
  matchesCounted: number;
  calculatedAt: string;
  calculatedByName: string;
  publishedAt: string | null;
  publishedByName: string | null;
  publishCount: number;
  announcedAt: string | null;
  podium: IRankingRow[];
  /** The whole frozen ranking; empty in list views. */
  rankings: IRankingRow[];
}

export type PointsAuditAction =
  | "MOTM_SELECTED"
  | "MOTM_OVERRIDDEN"
  | "MOTM_RESET"
  | "MOTM_PICK_LAPSED"
  | "MATCH_RECALCULATED"
  | "ALL_RECALCULATED"
  | "MONTH_CALCULATED"
  | "MONTH_TIE_RESOLVED"
  | "MONTH_PUBLISHED"
  | "MONTH_REPUBLISHED"
  | "MONTH_ANNOUNCED";

export interface IPointsAuditEntry {
  id: number;
  action: PointsAuditAction;
  matchId: number | null;
  month: string | null;
  playerId: number | null;
  playerName: string | null;
  details: string | null;
  performedBy: number | null;
  performedByName: string;
  performedAt: string;
}

export interface IRecalculation {
  matches: number;
  failed: number;
}
