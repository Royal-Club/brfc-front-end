import { IPlayerStatistics, IPlayerStatisticsData } from "../../state/features/statistics/statisticsTypes";

/** The stats the leaderboard can be ranked by. */
export type StatKey = keyof Pick<IPlayerStatistics, "goalsAndAssists" | "goalsScored" | "assists" | "matchesPlayed">;

export interface StatSort {
  key: StatKey;
  /** Column heading. */
  short: string;
  /** The stat in words. */
  label: string;
  /** What the leader in it is called. */
  award: string;
}

/** In the order of the leader tiles; the first is the default ranking, as on the server. */
export const STAT_SORTS: StatSort[] = [
  { key: "goalsAndAssists", short: "G+A", label: "Goals + assists", award: "Top contributor" },
  { key: "goalsScored", short: "G", label: "Goals", award: "Golden boot" },
  { key: "assists", short: "A", label: "Assists", award: "Playmaker" },
  { key: "matchesPlayed", short: "MP", label: "Matches", award: "Ever-present" },
];

export const sortOf = (key: StatKey) => STAT_SORTS.find((sort) => sort.key === key) ?? STAT_SORTS[0];

export interface RankedRow {
  row: IPlayerStatisticsData;
  /** Shared by players level on the stat, as in a league table: 1, 1, 3. */
  rank: number;
}

/** Highest first on the stat; level players by goal involvements, then goals, then name. */
export const rankBy = (rows: IPlayerStatisticsData[], key: StatKey): RankedRow[] => {
  const sorted = [...rows].sort(
    (a, b) =>
      b.statistics[key] - a.statistics[key] ||
      b.statistics.goalsAndAssists - a.statistics.goalsAndAssists ||
      b.statistics.goalsScored - a.statistics.goalsScored ||
      a.playerName.localeCompare(b.playerName)
  );
  let rank = 0;
  return sorted.map((row, i) => {
    if (i === 0 || row.statistics[key] !== sorted[i - 1].statistics[key]) rank = i + 1;
    return { row, rank };
  });
};

export interface StatLeader {
  value: number;
  player: IPlayerStatisticsData;
  /** Others level with them on the stat. */
  others: number;
}

/** Who leads the stat, and how many share the lead; null until somebody has any. */
export const leaderOf = (rows: IPlayerStatisticsData[], key: StatKey): StatLeader | null => {
  const ranked = rankBy(rows, key);
  const top = ranked[0];
  if (!top || top.row.statistics[key] <= 0) return null;
  return {
    value: top.row.statistics[key],
    player: top.row,
    others: ranked.filter((entry) => entry.rank === 1).length - 1,
  };
};
