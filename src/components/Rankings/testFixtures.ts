// Test data for the rankings and awards components. Imported by tests only.
import { IMatchPointsRow, IPeriodAward, IRankingRow } from "../../state/features/points/pointsTypes";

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
    rankings: [],
    ...extra,
});

/** A player's points from one match: a 1-0 win on {@code date} worth participation and the win. */
export const matchPointsRow = (matchId: number, date: string, extra: Partial<IMatchPointsRow> = {}): IMatchPointsRow => ({
    matchId,
    matchDate: `${date}T13:00:00Z`,
    month: date.slice(0, 7),
    tournamentId: 1,
    tournamentName: "Weekly Cup",
    matchOrder: 1,
    teamId: 1,
    teamName: "Team B",
    opponentName: "Team C",
    teamScore: 1,
    opponentScore: 0,
    teamPenalties: null,
    opponentPenalties: null,
    result: "WIN",
    motm: false,
    motmPoints: 0,
    totalPoints: 4,
    breakdown: [
        { key: "PARTICIPATION", label: "Match participation", unitPoints: 1, countsForMotm: false, count: 1, points: 1, note: null },
        { key: "WIN", label: "Match win", unitPoints: 3, countsForMotm: false, count: 1, points: 3, note: null },
    ],
    ...extra,
});

/** An RTK Query result that has loaded. */
export const loaded = <T,>(data: T) => ({ data, isLoading: false, isFetching: false, isError: false });
