import { IPlayerMatchHistory, IPlayerStatisticsData } from "../../state/features/statistics/statisticsTypes";
import {
    competitionsOf,
    currentRun,
    filterMatches,
    goalParticipation,
    highlightsOf,
    isWeeklySession,
    ordinal,
    performanceOf,
    rankAmong,
    rateRank,
    runLabel,
    seasonsIn,
    totalRank,
} from "./profileInsights";

const player = (playerId: number, matchesPlayed: number, goalsScored: number, assists = 0): IPlayerStatisticsData => ({
    playerId,
    playerName: `Player ${playerId}`,
    position: "Forward",
    statistics: { matchesPlayed, goalsScored, assists, goalsAndAssists: goalsScored + assists, yellowCards: 0, redCards: 0 },
});

let nextId = 1;
const match = (result: IPlayerMatchHistory["result"], teamScore: number, opponentScore: number, goalsScored = 0, assists = 0): IPlayerMatchHistory => ({
    matchId: nextId++,
    matchDate: "2026-12-08T12:00:00",
    teamScore,
    opponentScore,
    result,
    goalsScored,
    assists,
    yellowCards: 0,
    redCards: 0,
    minutesPlayed: 0,
});

describe("rankAmong", () => {
    it("shares a place between players level on the value", () => {
        expect(rankAmong([5, 3, 3, 1], 3)).toEqual({ rank: 2, of: 4, share: 0.75 });
    });

    it("fills the whole meter for the leader", () => {
        expect(rankAmong([5, 3, 1], 5)?.share).toBe(1);
    });
});

describe("club ranks", () => {
    const club = [player(1, 32, 11), player(2, 30, 20), player(3, 3, 6), player(4, 0, 0), player(5, 10, 2)];

    it("ranks a career total among everyone who has played", () => {
        expect(totalRank(club, 1, "goalsScored")).toMatchObject({ rank: 2, of: 4 });
    });

    it("ranks nothing on a total of zero", () => {
        expect(totalRank(club, 4, "goalsScored")).toBeNull();
    });

    it("leaves players with too few appearances out of per-match rates", () => {
        // Player 3's two goals a match from three appearances doesn't count against anyone.
        expect(rateRank(club, 1, "goalsScored")).toMatchObject({ rank: 2, of: 3 });
        expect(rateRank(club, 3, "goalsScored")).toBeNull();
    });
});

describe("highlightsOf", () => {
    it("finds the best match, the biggest win and the longest unbeaten run", () => {
        // Newest first.
        const log = [
            match("WIN", 7, 0, 2, 1),
            match("DRAW", 0, 0),
            match("DRAW", 1, 1, 0, 1),
            match("LOSS", 0, 1),
            match("WIN", 3, 1, 3),
            match("DRAW", 2, 2, 2),
        ];
        const highlights = highlightsOf(log);

        expect(highlights.bestMatch).toBe(log[4]); // 3 goals beats 2 goals and an assist
        expect(highlights.biggestWin).toBe(log[0]);
        expect(highlights.unbeaten).toMatchObject({ length: 3, first: log[2], last: log[0] });
        expect(highlights).toMatchObject({ scoredIn: 3, braces: 2, hatTricks: 1 });
    });

    it("has no records for a quiet career", () => {
        const highlights = highlightsOf([match("LOSS", 0, 2)]);
        expect(highlights.bestMatch).toBeUndefined();
        expect(highlights.biggestWin).toBeUndefined();
        expect(highlights.unbeaten).toBeUndefined();
    });
});

describe("currentRun", () => {
    it("counts wins and draws together as unbeaten", () => {
        const run = currentRun([match("DRAW", 0, 0), match("WIN", 2, 1), match("DRAW", 1, 1), match("LOSS", 0, 3)]);
        expect(run).toMatchObject({ kind: "unbeaten", length: 3 });
        expect(runLabel(run!)).toBe("Unbeaten in 3");
    });

    it("counts defeats in a row", () => {
        const run = currentRun([match("LOSS", 0, 1), match("LOSS", 1, 2), match("WIN", 1, 0)]);
        expect(runLabel(run!)).toBe("Lost 2 in a row");
    });

    it("names the latest result for a run of one", () => {
        expect(runLabel(currentRun([match("WIN", 1, 0), match("LOSS", 0, 1)])!)).toBe("Won last match");
        expect(runLabel(currentRun([match("LOSS", 0, 1), match("DRAW", 0, 0)])!)).toBe("Lost last match");
    });

    it("has no run before a first match", () => {
        expect(currentRun([])).toBeNull();
    });
});

describe("ordinal", () => {
    it.each([
        [1, "1st"],
        [2, "2nd"],
        [3, "3rd"],
        [4, "4th"],
        [11, "11th"],
        [12, "12th"],
        [13, "13th"],
        [21, "21st"],
        [112, "112th"],
    ])("%i is %s", (n, expected) => {
        expect(ordinal(n)).toBe(expected);
    });
});

describe("filtering the log", () => {
    const at = (matchDate: string, tournamentName: string): IPlayerMatchHistory => ({ ...match("DRAW", 0, 0), matchDate, tournamentName });
    // Newest first. 31 Dec 2025 20:00 UTC is already 1 Jan 2026 in Dhaka.
    const log = [
        at("2026-12-08T13:00:00", "Weekly 08.12.2026"),
        at("2026-06-14T13:00:00", "Summer Cup"),
        at("2025-12-31T20:00:00", "Weekly 01.01.2026"),
        at("2025-11-02T13:00:00", "weekly - 02.11.2025"),
        at("2025-03-01T13:00:00", "Winter League"),
    ];

    it("tells weekly sessions from tournaments by name", () => {
        expect(isWeeklySession("Weekly 08.12.2026")).toBe(true);
        expect(isWeeklySession("  weekly - 02.11.2025")).toBe(true);
        expect(isWeeklySession("Weeklyish Cup")).toBe(false);
        expect(isWeeklySession("Summer Cup")).toBe(false);
        expect(isWeeklySession(undefined)).toBe(false);
    });

    it("lists seasons by the year on the club clock, newest first", () => {
        expect(seasonsIn(log)).toEqual(["2026", "2025"]);
    });

    it("filters by season and by kind together", () => {
        expect(filterMatches(log, { season: "2026", kind: "all" })).toEqual([log[0], log[1], log[2]]);
        expect(filterMatches(log, { season: "all", kind: "weekly" })).toEqual([log[0], log[2], log[3]]);
        expect(filterMatches(log, { season: "2025", kind: "tournament" })).toEqual([log[4]]);
    });

    it("groups competitions, the most recent first, wherever their matches fall", () => {
        const interleaved = [at("2026-12-08T13:00:00", "A"), at("2026-12-01T13:00:00", "B"), at("2026-11-24T13:00:00", "A")];
        expect(competitionsOf(interleaved).map(c => [c.name, c.matches.length])).toEqual([
            ["A", 2],
            ["B", 1],
        ]);
    });
});

describe("performanceOf", () => {
    const carded = (yellowCards: number, redCards: number): IPlayerMatchHistory => ({ ...match("LOSS", 1, 2), yellowCards, redCards });

    it("adds up the record, goals and assists", () => {
        const performance = performanceOf([match("WIN", 3, 1, 2), match("DRAW", 1, 1, 0, 1), match("LOSS", 0, 2)]);
        expect(performance).toMatchObject({ apps: 3, w: 1, d: 1, l: 1, goals: 2, assists: 1, teamGoals: 4 });
        expect(goalParticipation(performance)).toBe(0.75);
    });

    it("counts two yellows in a match as a yellow and a second yellow, not also a straight red", () => {
        const performance = performanceOf([carded(1, 0), carded(2, 1), carded(0, 1), carded(1, 1)]);
        expect(performance).toMatchObject({ yellowCards: 3, secondYellows: 1, straightReds: 2 });
    });

    it("has no participation when the team never scored", () => {
        expect(goalParticipation(performanceOf([match("LOSS", 0, 1)]))).toBeNull();
    });
});
