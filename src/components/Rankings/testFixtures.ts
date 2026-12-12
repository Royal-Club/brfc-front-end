// Test data for the rankings and awards components. Imported by tests only.
import { IPeriodAward, IRankingRow } from "../../state/features/points/pointsTypes";

/** A ranking row with every number zero unless given. */
export const rankingRow = (playerId: number, playerName: string, extra: Partial<IRankingRow> = {}): IRankingRow => ({
    position: 1,
    rank: 1,
    tied: false,
    adminOrder: null,
    playerId,
    playerName,
    playingPosition: "STRIKER",
    points: 0,
    individualPoints: 0,
    matches: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    cleanSheets: 0,
    goals: 0,
    assists: 0,
    hatTricks: 0,
    penaltySaves: 0,
    motmAwards: 0,
    yellowCards: 0,
    redCards: 0,
    ownGoals: 0,
    ...extra,
});

/** A decided day or week won by {@code winners}. */
export const periodAward = (
    period: "DAY" | "WEEK",
    firstDay: string,
    lastDay: string,
    winners: IRankingRow[],
    extra: Partial<IPeriodAward> = {},
): IPeriodAward => ({
    period,
    firstDay,
    lastDay,
    timeZone: "Asia/Dhaka",
    decided: true,
    live: false,
    matchesCounted: 6,
    winners,
    leaders: winners,
    ...extra,
});

/** An RTK Query result that has loaded. */
export const loaded = <T,>(data: T) => ({ data, isLoading: false, isFetching: false, isError: false });
