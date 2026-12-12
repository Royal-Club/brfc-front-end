import { teamStatsOf } from "./teamStats";

const HOME = 1;
const AWAY = 2;

const event = (eventType: string, teamId: number | null, relatedPlayerId?: number) => ({ eventType, teamId, relatedPlayerId });

const byKey = (events: ReturnType<typeof event>[]) =>
    Object.fromEntries(teamStatsOf(events, HOME, AWAY).map((stat) => [stat.key, [stat.home, stat.away]]));

describe("teamStatsOf", () => {
    it("lists goals, assists, cards and penalty saves in that order, at nil for a match with no events", () => {
        const stats = teamStatsOf([], HOME, AWAY);
        expect(stats.map((stat) => stat.label)).toEqual(["Goals", "Assists", "Yellow cards", "Red cards", "Penalty saves"]);
        expect(stats.every((stat) => stat.home === 0 && stat.away === 0)).toBe(true);
    });

    it("counts each goal for the side it is credited to, an own goal for the opponent", () => {
        const stats = byKey([event("GOAL", HOME), event("GOAL", HOME), event("GOAL", AWAY), event("OWN_GOAL", AWAY)]);
        expect(stats.goals).toEqual([3, 1]);
    });

    it("counts a goal with its assisting player, and an assist recorded on its own, as an assist", () => {
        const stats = byKey([event("GOAL", HOME, 7), event("GOAL", HOME), event("ASSIST", AWAY), event("OWN_GOAL", AWAY, 9)]);
        expect(stats.assists).toEqual([1, 1]);
    });

    it("counts cards and penalty saves for the player's own team", () => {
        const stats = byKey([
            event("YELLOW_CARD", HOME),
            event("YELLOW_CARD", AWAY),
            event("YELLOW_CARD", AWAY),
            event("RED_CARD", AWAY),
            event("PENALTY_SAVE", HOME),
        ]);
        expect(stats.yellow).toEqual([1, 2]);
        expect(stats.red).toEqual([0, 1]);
        expect(stats.saves).toEqual([1, 0]);
    });

    it("leaves out the kick-off, the final whistle and events with no team", () => {
        const stats = byKey([event("MATCH_STARTED", null), event("MATCH_COMPLETED", null), event("GOAL", null), event("SUBSTITUTION", HOME)]);
        expect(Object.values(stats).every(([home, away]) => home === 0 && away === 0)).toBe(true);
    });
});
