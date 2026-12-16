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
  /**
   * The rank this player held before the latest match day of the ranking's period; null for a
   * player who had not played by then. Only live rankings carry it (see IRankings.movementSince).
   */
  previousRank?: number | null;
}

/** A season is a calendar year in club time: "2026". */
export type RankingScope = "ALL_TIME" | "SEASON" | "MONTH";

export interface IRankings {
  scope: RankingScope;
  month: string | null;
  season?: string | null;
  timeZone: string;
  matchesCounted: number;
  /**
   * The latest match day of the period (yyyy-MM-dd): previousRank is where each player stood
   * before it. Null when the period has no earlier match day to compare with.
   */
  movementSince?: string | null;
  /** The whole club's points over the period, rule by rule. */
  breakdown?: IPointBreakdownLine[];
  rows: IRankingRow[];
}

/** The club's numbers for one month, for the trend over recent months. */
export interface IMonthTrendRow {
  month: string;
  matches: number;
  points: number;
  goals: number;
  assists: number;
  motm: number;
}

/** A decided Man of the Match, seen from the winner's side of the match. */
export interface IRecentMotm {
  matchId: number;
  matchDate: string;
  /** The match's number in its tournament ("Match 3"); null when it has none. */
  matchOrder: number | null;
  tournamentId: number | null;
  tournamentName: string | null;
  teamName: string;
  opponentName: string | null;
  teamScore: number;
  opponentScore: number;
  teamPenalties: number | null;
  opponentPenalties: number | null;
  playerId: number;
  playerName: string;
  playingPosition: string | null;
  goals: number;
  assists: number;
  /** The player's points for the match, the Man of the Match bonus included. */
  points: number;
  motmPoints: number;
}

/** One completed match of a match day, and where its Man of the Match stands. */
export interface IMatchDayMatch {
  matchId: number;
  matchDate: string;
  /** The match's number in its tournament ("Match 3"); null when it has none. */
  matchOrder: number | null;
  tournamentId: number | null;
  tournamentName: string | null;
  homeTeamName: string;
  awayTeamName: string;
  homeScore: number;
  awayScore: number;
  homePenalties: number | null;
  awayPenalties: number | null;
  status: MotmStatus;
  /** Every Man of the Match, each from their own side: one, those sharing it, or none while it waits. */
  winners: IRecentMotm[];
}

/** Every completed match of one match day with its Man of the Match: each match has its own. */
export interface IMatchDayMotm {
  /** yyyy-MM-dd, club time. */
  day: string;
  timeZone: string;
  /** Nothing is left to play that day. */
  decided: boolean;
  /** One of its matches is being played right now. */
  live: boolean;
  /** In the order they were played, the ones still waiting for a pick included. */
  matches: IMatchDayMatch[];
}

/** A completed match whose Man of the Match waits for the scorer to settle a tie. */
export interface IPendingMotm {
  matchId: number;
  matchDate: string;
  tournamentName: string | null;
  matchOrder: number | null;
  homeTeamName: string;
  awayTeamName: string;
  /** Players level on every rule. */
  tiedPlayers: number;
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

export type MotmStatus = "AUTO" | "TIE_PENDING" | "ADMIN_TIEBREAK" | "ADMIN_SHARED" | "ADMIN_OVERRIDE" | "NO_CANDIDATES";
export type MotmDecidedBy =
  | "POINTS"
  | "GOALS"
  | "ASSISTS"
  | "HAT_TRICK"
  | "PENALTY_SAVES"
  | "SOLE_CANDIDATE"
  | "ADMIN";
/** A pick from a tie, an override of the rules, or the award shared between the players left level. */
export type MotmManualKind = "TIEBREAK" | "OVERRIDE" | "SHARE";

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
  /** The player picked; null for a share, whose players are the match's winners. */
  playerId: number | null;
  playerName: string | null;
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
  /** The Man of the Match; null when there is none yet or the award is shared. */
  motm: IMatchPlayerPoints | null;
  /** Every Man of the Match: one, those sharing the award, or none. */
  winners: IMatchPlayerPoints[];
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
  | "MOTM_SHARED"
  | "MOTM_OVERRIDDEN"
  | "MOTM_RESET"
  | "MOTM_PICK_LAPSED"
  | "MATCH_RECALCULATED"
  | "PLAYER_REMOVED_FROM_TEAM"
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

// --- Player of the Day / Week ---------------------------------------------------------------------

/** A match day (a session, run past midnight included) or a club week, in club time. */
export type AwardPeriod = "DAY" | "WEEK";

/** One period's award, worked out live from the stored match points. */
export interface IPeriodAward {
  period: AwardPeriod;
  /** yyyy-MM-dd, club time. */
  firstDay: string;
  /** The same as firstDay for a day. */
  lastDay: string;
  timeZone: string;
  /** Nothing left to play can change it. */
  decided: boolean;
  /** One of its matches is being played right now. */
  live: boolean;
  matchesCounted: number;
  /** Rank 1: more than one when level on every rule; empty without points. */
  winners: IRankingRow[];
  /** The best few, winners first. */
  leaders: IRankingRow[];
  /** Every player of the period in award order, winners first: only on one period (getPeriodAward), empty in lists. */
  rankings: IRankingRow[];
}

// --- Badges -------------------------------------------------------------------------------------

/**
 * The badges the server knows. A string from a newer server still renders, as a plain badge: see
 * badgeDesigns.
 */
export type BadgeType = "MAN_OF_THE_MATCH" | "PLAYER_OF_THE_DAY" | "PLAYER_OF_THE_WEEK" | "PLAYER_OF_THE_MONTH";

export interface IBadgeEarning {
  /** The club-time match day, yyyy-MM-dd. */
  earnedOn: string;
  /** A match day or week's first day (yyyy-MM-dd), a month (yyyy-MM); null for a match. */
  period: string | null;
  matchId: number | null;
  points: number | null;
  /** Level on every rule with another winner, who earned it too. */
  shared: boolean;
  detail: string;
}

export interface IBadge {
  type: BadgeType | string;
  /** Null for a badge without tiers; a podium place for Player of the Month. */
  tier: number | null;
  label: string;
  tierLabel: string | null;
  description: string;
  /** 0 while locked. */
  count: number;
  lastEarnedOn: string | null;
  /** Newest first. */
  earnings: IBadgeEarning[];
}

export interface IPlayerBadges {
  playerId: number;
  playerName: string;
  unlocked: number;
  total: number;
  /** Every badge there is, earned or not, in display order. */
  badges: IBadge[];
}
