import { IMatchEvent, MatchEventType } from "../../../state/features/fixtures/fixtureTypes";
import { goalCreditedTeamId } from "../../../utils/matchResult";

/** One line of the team comparison: what it counts, and each side's number. */
export interface TeamStat {
    key: string;
    label: string;
    home: number;
    away: number;
}

type Event = Pick<IMatchEvent, "eventType" | "teamId" | "relatedPlayerId">;

/**
 * What each line counts for a side. A goal counts for the side it is credited to, so an own goal
 * counts for the opponent; an assist is a goal with its assisting player, or an assist recorded on
 * its own; everything else counts for the player's own team.
 */
const STATS: Array<{ key: string; label: string; counts: (event: Event, teamId: number, home: number, away: number) => boolean }> = [
    {
        key: "goals",
        label: "Goals",
        counts: (event, teamId, home, away) => goalCreditedTeamId(event, home, away) === teamId,
    },
    {
        key: "assists",
        label: "Assists",
        counts: (event, teamId) =>
            event.teamId === teamId &&
            ((event.eventType === MatchEventType.GOAL && event.relatedPlayerId != null) ||
                event.eventType === MatchEventType.ASSIST),
    },
    {
        key: "yellow",
        label: "Yellow cards",
        counts: (event, teamId) => event.teamId === teamId && event.eventType === MatchEventType.YELLOW_CARD,
    },
    {
        key: "red",
        label: "Red cards",
        counts: (event, teamId) => event.teamId === teamId && event.eventType === MatchEventType.RED_CARD,
    },
    {
        key: "saves",
        label: "Penalty saves",
        counts: (event, teamId) => event.teamId === teamId && event.eventType === MatchEventType.PENALTY_SAVE,
    },
];

/** The two sides side by side, from the recorded events: goals, assists, cards and penalty saves. */
export function teamStatsOf(events: Event[], homeTeamId: number, awayTeamId: number): TeamStat[] {
    const count = (teamId: number, counts: (typeof STATS)[number]["counts"]) =>
        events.filter((event) => counts(event, teamId, homeTeamId, awayTeamId)).length;
    return STATS.map(({ key, label, counts }) => ({
        key,
        label,
        home: count(homeTeamId, counts),
        away: count(awayTeamId, counts),
    }));
}
