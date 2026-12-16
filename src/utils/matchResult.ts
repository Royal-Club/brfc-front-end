import { MatchEventType } from "../state/features/fixtures/fixtureTypes";

/** The parts of a match its result is read from. */
export interface MatchResultFields {
  matchStatus: string;
  homeTeamScore?: number | null;
  awayTeamScore?: number | null;
  homePenaltyScore?: number | null;
  awayPenaltyScore?: number | null;
  groupName?: string | null;
}

export type MatchOutcome = "HOME" | "AWAY" | "DRAW";

/** Both shootout scores are on record. */
export function hasPenaltyShootout(match: MatchResultFields): boolean {
  return match.homePenaltyScore != null && match.awayPenaltyScore != null;
}

/**
 * Who won a completed match, or null while it has no result. A level score settled on penalties
 * goes to the shootout winner; the goals stay as they were.
 */
export function getMatchOutcome(match: MatchResultFields): MatchOutcome | null {
  if (match.matchStatus !== "COMPLETED") return null;
  const home = match.homeTeamScore || 0;
  const away = match.awayTeamScore || 0;
  if (home > away) return "HOME";
  if (away > home) return "AWAY";
  if (hasPenaltyShootout(match)) {
    const homePens = match.homePenaltyScore as number;
    const awayPens = match.awayPenaltyScore as number;
    if (homePens > awayPens) return "HOME";
    if (awayPens > homePens) return "AWAY";
  }
  return "DRAW";
}

/** e.g. "4–3 pens", or "" when there was no shootout. */
export function formatPenalties(match: MatchResultFields): string {
  if (!hasPenaltyShootout(match)) return "";
  return `${match.homePenaltyScore}–${match.awayPenaltyScore} pens`;
}

/** A group match may end level; only a knockout match goes to penalties. */
export function isGroupMatch(match: MatchResultFields): boolean {
  return !!match.groupName && match.groupName.trim() !== "";
}

/** The server accepts a shootout only for a level knockout match. */
export function canHavePenaltyShootout(match: MatchResultFields): boolean {
  return (match.homeTeamScore || 0) === (match.awayTeamScore || 0) && !isGroupMatch(match);
}

/* ------------------------------------------------------------------ */
/* Goals                                                                */
/* ------------------------------------------------------------------ */

interface GoalEventFields {
  eventType: string;
  teamId?: number | null;
}

/** GOAL and OWN_GOAL both move the score. */
export function isScoringEvent(event: GoalEventFields): boolean {
  return event.eventType === MatchEventType.GOAL || event.eventType === MatchEventType.OWN_GOAL;
}

/**
 * The team a goal counts for. A goal counts for the scorer's team; an own goal is recorded against
 * the player who scored it and his own team, so it counts for the other one.
 */
export function goalCreditedTeamId(
  event: GoalEventFields,
  homeTeamId: number,
  awayTeamId: number
): number | null {
  if (event.eventType === MatchEventType.GOAL) return event.teamId ?? null;
  if (event.eventType === MatchEventType.OWN_GOAL) {
    if (event.teamId === homeTeamId) return awayTeamId;
    if (event.teamId === awayTeamId) return homeTeamId;
  }
  return null;
}

/** The goals that count for a team: its own goals and the opponent's own goals. */
export function goalsForTeam<E extends GoalEventFields>(
  events: E[],
  teamId: number,
  homeTeamId: number,
  awayTeamId: number
): E[] {
  return events.filter((event) => goalCreditedTeamId(event, homeTeamId, awayTeamId) === teamId);
}

/** Shown after the scorer's name of an own goal. */
export const OWN_GOAL_LABEL = "(OG)";

/** Stands for whoever filled in for a team short of players: their goals are nobody's. */
export const PROXY_LABEL = "Proxy player";

/** Who scored a goal: its player, or PROXY_LABEL for a proxy's goal, which names nobody. */
export const scorerName = (event: { proxy?: boolean; playerName?: string | null }): string =>
  event.proxy ? PROXY_LABEL : event.playerName || "Unknown";
