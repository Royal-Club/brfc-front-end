import { IPlayerStatisticsData } from "../../state/features/statistics/statisticsTypes";
import { leaderOf, rankBy, sortOf } from "./playerStatsBoard";

const row = (playerId: number, playerName: string, goals: number, assists: number, matches = 10): IPlayerStatisticsData => ({
  playerId,
  playerName,
  position: "Striker",
  statistics: {
    matchesPlayed: matches,
    goalsScored: goals,
    assists,
    goalsAndAssists: goals + assists,
    yellowCards: 0,
    redCards: 0,
  },
});

const ROWS = [row(1, "Cy", 3, 1), row(2, "Al", 4, 0), row(3, "Bo", 0, 6, 20), row(4, "Di", 1, 0)];

describe("rankBy", () => {
  it("ranks highest first, level players sharing a rank as in a league table", () => {
    const ranked = rankBy(ROWS, "goalsAndAssists");
    expect(ranked.map(({ row: r, rank }) => [r.playerName, rank])).toEqual([
      ["Bo", 1],
      ["Al", 2],
      ["Cy", 2],
      ["Di", 4],
    ]);
  });

  it("orders level players by goal involvements, then goals, then name", () => {
    // Al and Cy have four involvements each; Al scored more of his.
    expect(rankBy(ROWS, "goalsAndAssists")[1].row.playerName).toBe("Al");
    expect(rankBy([row(1, "Zed", 1, 0), row(2, "Amy", 1, 0)], "goalsScored").map((r) => r.row.playerName)).toEqual([
      "Amy",
      "Zed",
    ]);
  });

  it("does not change the rows it is given", () => {
    const before = ROWS.map((r) => r.playerId);
    rankBy(ROWS, "goalsScored");
    expect(ROWS.map((r) => r.playerId)).toEqual(before);
  });
});

describe("leaderOf", () => {
  it("names the leader and how many share the lead", () => {
    expect(leaderOf(ROWS, "goalsScored")).toEqual({ value: 4, player: ROWS[1], others: 0 });
    expect(leaderOf([row(1, "Al", 2, 0), row(2, "Bo", 2, 0)], "goalsScored")?.others).toBe(1);
  });

  it("has no leader until somebody has any", () => {
    expect(leaderOf([row(1, "Al", 0, 0)], "goalsScored")).toBeNull();
    expect(leaderOf([], "assists")).toBeNull();
  });
});

it("knows each stat's names", () => {
  expect(sortOf("goalsScored")).toMatchObject({ short: "G", award: "Golden boot" });
});
