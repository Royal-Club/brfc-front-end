import { BasicResType } from "../../responesTypes";

// Enums for match and event types
export enum MatchStatus {
  SCHEDULED = "SCHEDULED",
  ONGOING = "ONGOING",
  PAUSED = "PAUSED",
  COMPLETED = "COMPLETED",
  /** Never played: the tournament ended before kick-off. Counts toward nothing. */
  CANCELLED = "CANCELLED",
}

export enum MatchEventType {
  GOAL = "GOAL",
  /** Recorded against the player who scored it and his own team; the goal counts for the opponent. */
  OWN_GOAL = "OWN_GOAL",
  ASSIST = "ASSIST",
  RED_CARD = "RED_CARD",
  YELLOW_CARD = "YELLOW_CARD",
  SUBSTITUTION = "SUBSTITUTION",
  INJURY = "INJURY",
  /** A goalkeeper stops a penalty during play; never moves the score. */
  PENALTY_SAVE = "PENALTY_SAVE",
  MATCH_STARTED = "MATCH_STARTED",
  MATCH_COMPLETED = "MATCH_COMPLETED",
}

export enum TournamentType {
  ROUND_ROBIN = "ROUND_ROBIN",
  DOUBLE_ROUND_ROBIN = "DOUBLE_ROUND_ROBIN",
  GROUP_STAGE = "GROUP_STAGE",
  KNOCKOUT = "KNOCKOUT",
}

// Fixture/Match Types
export interface IFixture {
  id: number;
  tournamentId: number;
  tournamentName: string;
  homeTeamId: number;
  homeTeamName: string;
  awayTeamId: number;
  awayTeamName: string;
  venueId: number | null;
  venueName: string | null;
  matchDate: string;
  matchStatus: MatchStatus | string;
  homeTeamScore: number;
  awayTeamScore: number;
  /** Set only when a level knockout match was settled on penalties. */
  homePenaltyScore?: number | null;
  awayPenaltyScore?: number | null;
  homeYellowCards?: number;
  homeRedCards?: number;
  awayYellowCards?: number;
  awayRedCards?: number;
  matchOrder: number;
  round: number | null; // This is the roundNumber
  roundNumber?: number | null; // Explicit roundNumber field (if backend provides it separately)
  groupName: string | null;
  matchDurationMinutes?: number;
  elapsedTimeSeconds?: number;
  startedAt: string | null;
  /** When the clock last started running (kick-off or resume); null while it stands still. */
  resumedAt?: string | null;
  completedAt: string | null;
  createdDate?: string;
  updatedDate?: string;
}

// Fixture List Response
export interface IGetFixturesResponse extends BasicResType {
  content: IFixture[];
  numberOfElement: number;
}

// Match Details Response
export interface IGetMatchResponse extends BasicResType {
  content: IFixture;
}

// Fixture Generation Request - Simplified API
export interface IFixtureGenerationRequest {
  tournamentId: number;
  teamIds: number[];
  matchDates: string[];
  timeGapMinutes?: number;
  matchDurationMinutes?: number;
  venueId?: number;
  tournamentType?: TournamentType;
}

// Match Statistics
export interface IMatchStatistics {
  playerId: number;
  playerName: string;
  teamId: number;
  teamName: string;
  goalsScored: number;
  assists: number;
  redCards: number;
  yellowCards: number;
  substitutionIn?: number;
  substitutionOut?: number;
  minutesPlayed?: number;
}

// Match Statistics Response
export interface IGetMatchStatisticsResponse extends BasicResType {
  content: IMatchStatistics[];
  numberOfElement: number;
}

// Match Events Response
export interface IGetMatchEventsResponse extends BasicResType {
  content: IMatchEvent[];
  numberOfElement: number;
}

// Elapsed Time Response
export interface IGetElapsedTimeResponse extends BasicResType {
  content: {
    matchId: number;
    elapsedTimeSeconds: number;
    elapsedTimeMinutes: number;
    matchStatus: string;
  };
}

// Match Event Types
export interface IMatchEvent {
  id: number;
  matchId: number;
  eventType: MatchEventType | string;
  playerId?: number | null;  // Optional for system events (MATCH_STARTED, MATCH_COMPLETED)
  playerName?: string | null;  // Optional for system events
  teamId?: number | null;  // Optional for system events
  teamName?: string | null;  // Optional for system events
  eventTime: number;
  description?: string;
  relatedPlayerId?: number;
  relatedPlayerName?: string;
  details?: string;
  createdDate?: string;
  /** A goal or own goal scored by a proxy: it counts for the score and names no player. */
  proxy?: boolean;
}

// Match Event Request
export interface IRecordMatchEventRequest {
  matchId: number;
  eventType: MatchEventType | string;
  /** Left out for a proxy's goal; required otherwise. */
  playerId?: number;
  /** A goal or own goal scored by a proxy standing in for the team: no player is named or credited. */
  proxy?: boolean;
  teamId: number;
  eventTime: number;
  description?: string;
  relatedPlayerId?: number;
  details?: string;
}

// Match Event Response
export interface IRecordMatchEventResponse extends BasicResType {
  content: IMatchEvent;
}

// Match Event Update Request
/**
 * A correction to a recorded event. With eventType it restates who and what the event is: teamId
 * and playerId come with it, and relatedPlayerId (a goal's assist) is null for none. Without it only
 * the minute changes. A description or details left out keep what the event has. A goal or own goal
 * restated as a proxy's comes with proxy true and no playerId.
 */
export interface IUpdateMatchEventRequest {
  eventTime: number;
  eventType?: MatchEventType | string;
  teamId?: number;
  playerId?: number;
  proxy?: boolean;
  relatedPlayerId?: number | null;
  description?: string;
  details?: string;
}

// Match Event Update Response
export interface IUpdateMatchEventResponse extends BasicResType {
  content: IMatchEvent;
}

// Bulk Match Update
export interface IBulkMatchUpdateRequest {
  matchStatus?: MatchStatus | string;
  homeTeamScore?: number;
  awayTeamScore?: number;
  elapsedTimeSeconds?: number;
}

// Match Status Update Responses
export interface IStartMatchRequest {
  matchId: number;
  venueId?: number;
  matchDurationMinutes?: number;
}

export interface IStartMatchResponse extends BasicResType {
  content: IFixture;
}

export interface IPauseMatchResponse extends BasicResType {
  content: IFixture;
}

export interface IResumeMatchResponse extends BasicResType {
  content: IFixture;
}

export interface ICompleteMatchRequest {
  matchId: number;
  /** Only for a knockout match that ended level; leave both out otherwise. */
  homePenaltyScore?: number;
  awayPenaltyScore?: number;
}

export interface IUpdatePenaltyShootoutRequest {
  matchId: number;
  /** Both null removes the shootout. */
  homePenaltyScore: number | null;
  awayPenaltyScore: number | null;
}

export interface ICompleteMatchResponse extends BasicResType {
  content: IFixture;
}

export interface IUpdateMatchResponse extends BasicResType {
  content: IFixture;
}

// Elapsed Time Update Response
export interface IUpdateElapsedTimeResponse extends BasicResType {}

// Score Update Response
export interface IUpdateScoreResponse extends BasicResType {}

// Update Fixture Response
export interface IUpdateFixtureResponse extends BasicResType {
  content: IFixture;
}

// Clear Fixtures Response
export interface IClearFixturesResponse extends BasicResType {}

// Delete Event Response
export interface IDeleteEventResponse extends BasicResType {}

// Create Match Request
export interface ICreateMatchRequest {
  tournamentId: number;
  roundId?: number;
  groupId?: number;
  homeTeamId: number;
  awayTeamId: number;
  matchDate: string;
  venueId?: number;
  matchOrder?: number;
  matchDurationMinutes?: number;
  groupName?: string;
}

// Create Match Response
export interface ICreateMatchResponse extends BasicResType {
  content: IFixture;
}

// Delete Match Response
export interface IDeleteMatchResponse extends BasicResType {}

// Match Order Update Request
export interface IMatchOrderUpdateRequest {
  matchOrders: Array<{
    matchId: number;
    matchOrder: number;
  }>;
}

// Match Order Update Response
export interface IMatchOrderUpdateResponse extends BasicResType {}

// If your API returns { content: IFixture }, you may need:
// export interface IFixtureResponse {
//   content: IFixture;
// }

// And update the query type in fixturesSlice.ts to:
// getFixtureById: builder.query<IFixtureResponse, { fixtureId: number }>({

// But based on the error, it seems the API returns IFixture directly, so the above changes should work.
