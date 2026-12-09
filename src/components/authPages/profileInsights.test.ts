import { IPlayerMatchHistory, IPlayerStatisticsData } from "../../state/features/statistics/statisticsTypes";
import { currentRun, highlightsOf, ordinal, rankAmong, rateRank, runLabel, totalRank } from "./profileInsights";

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
