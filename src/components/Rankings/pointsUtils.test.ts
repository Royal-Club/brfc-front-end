import { IRankingRow } from "../../state/features/points/pointsTypes";
import {
    CATEGORIES,
    andList,
    cardWeight,
    groupMatchesByMonth,
    leadingMonths,
    monthLabel,
    percentOfMatches,
    perMatch,
    playerRecordOf,
    rankFor,
    recentMonths,
    shiftMonth,
    signed,
} from "./pointsUtils";
import { matchPointsRow } from "./testFixtures";

const row = (playerId: number, overrides: Partial<IRankingRow> = {}): IRankingRow => ({
    position: playerId,
    rank: playerId,
    tied: false,
    adminOrder: null,
    playerId,
    playerName: `Player ${playerId}`,
    playingPosition: "STRIKER",
    points: 0,
    individualPoints: 0,
    matches: 5,
    wins: 0,
    draws: 0,
    losses: 5,
    cleanSheets: 0,
    goals: 0,
    assists: 0,
    hatTricks: 0,
    penaltySaves: 0,
    motmAwards: 0,
    yellowCards: 0,
    redCards: 0,
    ownGoals: 0,
    ...overrides,
});

const category = (key: string) => {
    const found = CATEGORIES.find((c) => c.key === key);
    if (!found) throw new Error(key);
    return found;
};

describe("months", () => {
    it("moves across year ends", () => {
        expect(shiftMonth("2026-01", -1)).toBe("2025-12");
        expect(shiftMonth("2026-12", 1)).toBe("2027-01");
        expect(recentMonths(3, "2026-02")).toEqual(["2026-02", "2026-01", "2025-12"]);
    });

    it("labels a month whatever the viewer's zone", () => {
        expect(monthLabel("2026-11")).toBe("November 2026");
        expect(monthLabel("2026-01", true)).toBe("Jan 2026");
    });
});

describe("rankFor", () => {
    it("keeps the server's official order and ties for points", () => {
        const rows = [row(1, { points: 9, rank: 1, tied: true }), row(2, { points: 9, rank: 1, tied: true }), row(3, { points: 4, rank: 3 })];
        expect(rankFor(category("points"), rows, 0).map((r) => [r.rank, r.tied])).toEqual([
            [1, true],
            [1, true],
            [3, false],
        ]);
    });

    it("orders scorers by goals, then fewer matches, sharing a rank when level", () => {
        const rows = [
            row(1, { goals: 4, matches: 6 }),
            row(2, { goals: 4, matches: 5 }),
            row(3, { goals: 2, matches: 5 }),
            row(4, { goals: 2, matches: 5 }),
            row(5, { goals: 0 }),
        ];
        const ranked = rankFor(category("goals"), rows, 0);
        expect(ranked.map((r) => r.row.playerId)).toEqual([2, 1, 3, 4]);
        expect(ranked.map((r) => r.rank)).toEqual([1, 2, 3, 3]);
        expect(ranked.map((r) => r.tied)).toEqual([false, false, true, true]);
    });

    it("ranks fair play by card weight, a red counting as three yellows, among regulars only", () => {
        const rows = [
            row(1, { yellowCards: 2, matches: 8 }),
            row(2, { redCards: 1, matches: 8 }),
            row(3, { matches: 8 }),
            row(4, { matches: 1 }),
        ];
        expect(cardWeight(rows[1])).toBe(3);
        expect(rankFor(category("fairplay"), rows, 5).map((r) => r.row.playerId)).toEqual([3, 1, 2]);
    });

    it("lists goalkeepers and anyone who saved a penalty", () => {
        const rows = [
            row(1, { playingPosition: "GOALKEEPER", cleanSheets: 3 }),
            row(2, { penaltySaves: 1 }),
            row(3, {}),
        ];
        expect(rankFor(category("keepers"), rows, 0).map((r) => r.row.playerId)).toEqual([2, 1]);
    });
});

it("signs point values", () => {
    expect(signed(2)).toBe("+2");
    expect(signed(-3)).toBe("-3");
    expect(signed(0)).toBe("0");
});

describe("the match log by month", () => {
    const matches = [
        matchPointsRow(1, "2026-12-08", { totalPoints: 7 }),
        matchPointsRow(2, "2026-12-01", { result: "DRAW", totalPoints: 2 }),
        matchPointsRow(3, "2026-06-23", { result: "LOSS", totalPoints: 1 }),
        matchPointsRow(4, "2026-02-09", { result: "DRAW", totalPoints: 3 }),
        matchPointsRow(5, "2026-02-02", { totalPoints: 5 }),
        matchPointsRow(6, "2026-02-01", { result: "LOSS", totalPoints: -1 }),
    ];

    it("groups matches by month, newest first, with each month's points and record", () => {
        const groups = groupMatchesByMonth(matches);

        expect(groups.map((g) => [g.month, g.matches.map((m) => m.matchId), g.points])).toEqual([
            ["2026-12", [1, 2], 9],
            ["2026-06", [3], 1],
            ["2026-02", [4, 5, 6], 7],
        ]);
        expect(groups[2]).toMatchObject({ wins: 1, draws: 1, losses: 1 });
    });

    it("keeps a month together when its matches are not next to each other", () => {
        const groups = groupMatchesByMonth([matches[0], matches[2], matches[1]]);
        expect(groups.map((g) => [g.month, g.matches.length])).toEqual([
            ["2026-12", 2],
            ["2026-06", 1],
        ]);
    });

    it("takes whole months until enough matches are in", () => {
        const groups = groupMatchesByMonth(matches);

        expect(leadingMonths(groups, 2).map((g) => g.month)).toEqual(["2026-12"]);
        expect(leadingMonths(groups, 3).map((g) => g.month)).toEqual(["2026-12", "2026-06"]);
        expect(leadingMonths(groups, 4).map((g) => g.month)).toEqual(["2026-12", "2026-06", "2026-02"]);
        expect(leadingMonths(groups, 0).map((g) => g.month)).toEqual(["2026-12"]);
        expect(leadingMonths([], 8)).toEqual([]);
    });
});

describe("a player's record", () => {
    const line = (key: string, count: number) => ({ key, label: key, unitPoints: 1, countsForMotm: false, count, points: count, note: null });

    it("counts each rule, and the losses as the matches neither won nor drawn", () => {
        const record = playerRecordOf([line("PARTICIPATION", 32), line("WIN", 8), line("DRAW", 16), line("GOAL", 11), line("YELLOW_CARD", 2)]);

        expect(record).toMatchObject({ matches: 32, wins: 8, draws: 16, losses: 8, goals: 11, yellowCards: 2, assists: 0, redCards: 0 });
    });

    it("never counts fewer than no losses", () => {
        expect(playerRecordOf([line("PARTICIPATION", 2), line("WIN", 2), line("DRAW", 1)]).losses).toBe(0);
        expect(playerRecordOf([]).matches).toBe(0);
    });

    it("works out rates per match, and zero before the first match", () => {
        expect(perMatch(11, 32)).toBe("0.34");
        expect(perMatch(114, 32, 1)).toBe("3.6");
        expect(perMatch(3, 0)).toBe("0.00");
        expect(percentOfMatches(10, 32)).toBe(31);
        expect(percentOfMatches(1, 0)).toBe(0);
    });
});

describe("a list of names", () => {
    it("joins the last with an ampersand and the rest with commas", () => {
        expect(andList([])).toBe("");
        expect(andList(["Ann"])).toBe("Ann");
        expect(andList(["Ann", "Ben"])).toBe("Ann & Ben");
        expect(andList(["Ann", "Ben", "Cal"])).toBe("Ann, Ben & Cal");
    });
});
