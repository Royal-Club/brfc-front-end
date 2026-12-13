import { CLUB_TIME_ZONE } from "../../utils/matchTime";
import { IMatchPointsRow, IPointBreakdownLine, IRankingRow } from "../../state/features/points/pointsTypes";
import { positionGroup } from "../../utils/playerStatsUtils";

/** Gold, silver, bronze: the Player of the Month places. */
export const MEDAL_COLOR = ["#D4AF37", "#C9D1D9", "#CD7F32"];
export const PLACE_LABEL = ["1st", "2nd", "3rd"];

/** The month a moment falls in on the club clock, as "yyyy-MM". */
export const clubMonthOf = (date: Date): string => {
    const parts = Object.fromEntries(
        new Intl.DateTimeFormat("en-CA", { timeZone: CLUB_TIME_ZONE, year: "numeric", month: "2-digit" })
            .formatToParts(date)
            .map((p) => [p.type, p.value]),
    ) as Record<string, string>;
    return `${parts.year}-${parts.month}`;
};

/** The month it is now on the club clock, as "yyyy-MM". */
export const currentClubMonth = (): string => clubMonthOf(new Date());

/** Today's day of the month on the club clock. */
export const clubDayOfMonth = (): number =>
    Number(new Intl.DateTimeFormat("en-GB", { timeZone: CLUB_TIME_ZONE, day: "numeric" }).format(new Date()));

/** "2026-11" moved by {@code by} months. */
export const shiftMonth = (month: string, by: number): string => {
    const [y, m] = month.split("-").map(Number);
    const d = new Date(Date.UTC(y, m - 1 + by, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};

/** "November 2026", or "Nov 2026" when short. */
export const monthLabel = (month: string, short = false): string => {
    const [y, m] = month.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).toLocaleString("en-GB", {
        month: short ? "short" : "long",
        year: "numeric",
        timeZone: "UTC",
    });
};

/** The last {@code count} months, newest first, starting at {@code from}. */
export const recentMonths = (count: number, from = currentClubMonth()): string[] =>
    Array.from({ length: count }, (_, i) => shiftMonth(from, -i));

export const signed = (n: number): string => (n > 0 ? `+${n}` : `${n}`);

/** "Ann", "Ann & Ben", "Ann, Ben & Cal": players sharing an award. */
export const andList = (names: string[]): string =>
    names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}`;

/** What a player has done, counted from their point breakdown. */
export interface PlayerRecord {
    matches: number;
    wins: number;
    draws: number;
    /** No rule scores a loss: the matches that were neither won nor drawn. */
    losses: number;
    cleanSheets: number;
    goals: number;
    assists: number;
    hatTricks: number;
    penaltySaves: number;
    motm: number;
    yellowCards: number;
    redCards: number;
    ownGoals: number;
}

export const playerRecordOf = (lines: IPointBreakdownLine[]): PlayerRecord => {
    const count = (key: string) => lines.find((l) => l.key === key)?.count ?? 0;
    const matches = count("PARTICIPATION");
    const wins = count("WIN");
    const draws = count("DRAW");
    return {
        matches,
        wins,
        draws,
        losses: Math.max(0, matches - wins - draws),
        cleanSheets: count("CLEAN_SHEET"),
        goals: count("GOAL"),
        assists: count("ASSIST"),
        hatTricks: count("HAT_TRICK"),
        penaltySaves: count("PENALTY_SAVE"),
        motm: count("MOTM"),
        yellowCards: count("YELLOW_CARD"),
        redCards: count("RED_CARD"),
        ownGoals: count("OWN_GOAL"),
    };
};

/** {@code n} a match, to {@code digits} places; 0 before the first match. */
export const perMatch = (n: number, matches: number, digits = 2): string => (matches > 0 ? n / matches : 0).toFixed(digits);

/** {@code n} as a whole percentage of the matches; 0 before the first match. */
export const percentOfMatches = (n: number, matches: number): number => (matches > 0 ? Math.round((n / matches) * 100) : 0);

/** One month of a player's match log: its matches in the order given, and what they add up to. */
export interface MatchMonthGroup {
    month: string;
    matches: IMatchPointsRow[];
    points: number;
    wins: number;
    draws: number;
    losses: number;
}

/** Matches by month, months in the order their first match comes (the server sends newest first). */
export const groupMatchesByMonth = (matches: IMatchPointsRow[]): MatchMonthGroup[] => {
    const groups = new Map<string, MatchMonthGroup>();
    for (const match of matches) {
        let group = groups.get(match.month);
        if (!group) {
            group = { month: match.month, matches: [], points: 0, wins: 0, draws: 0, losses: 0 };
            groups.set(match.month, group);
        }
        group.matches.push(match);
        group.points += match.totalPoints;
        if (match.result === "WIN") group.wins += 1;
        else if (match.result === "DRAW") group.draws += 1;
        else group.losses += 1;
    }
    return Array.from(groups.values());
};

/** Whole months from the first, until at least {@code min} matches are in: no month is cut short. */
export const leadingMonths = (groups: MatchMonthGroup[], min: number): MatchMonthGroup[] => {
    const shown: MatchMonthGroup[] = [];
    let count = 0;
    for (const group of groups) {
        if (count >= min && shown.length > 0) break;
        shown.push(group);
        count += group.matches.length;
    }
    return shown;
};

/** Card deduction as the point system counts it, for the fair-play order. */
export const cardWeight = (row: Pick<IRankingRow, "yellowCards" | "redCards">) => row.yellowCards + row.redCards * 3;

export type RankingCategory = "points" | "motm" | "goals" | "assists" | "keepers" | "fairplay";

export interface CategoryDef {
    key: RankingCategory;
    label: string;
    short: string;
    /** What the big number on each row is. */
    unit: (row: IRankingRow) => string;
    value: (row: IRankingRow) => number;
    /** Best first. Points keep the server's official order. */
    compare?: (a: IRankingRow, b: IRankingRow) => number;
    include?: (row: IRankingRow, minMatches: number) => boolean;
    empty: string;
    note?: (minMatches: number) => string;
}

const by =
    (...keys: Array<(r: IRankingRow) => number>) =>
    (a: IRankingRow, b: IRankingRow) => {
        for (const key of keys) {
            const d = key(a) - key(b);
            if (d !== 0) return d;
        }
        return 0;
    };

const desc = (f: (r: IRankingRow) => number) => (r: IRankingRow) => -f(r);
const plural = (n: number, one: string, many = `${one}s`) => (n === 1 ? one : many);

export const CATEGORIES: CategoryDef[] = [
    {
        key: "points",
        label: "Points",
        short: "Points",
        value: (r) => r.points,
        unit: (r) => plural(r.points, "pt", "pts"),
        empty: "No completed matches in this period yet.",
    },
    {
        key: "motm",
        label: "Man of the Match",
        short: "MOTM",
        value: (r) => r.motmAwards,
        unit: (r) => plural(r.motmAwards, "award"),
        compare: by(desc((r) => r.motmAwards), desc((r) => r.points)),
        include: (r) => r.motmAwards > 0,
        empty: "No Man of the Match awards in this period yet.",
    },
    {
        key: "goals",
        label: "Top scorers",
        short: "Goals",
        value: (r) => r.goals,
        unit: (r) => plural(r.goals, "goal"),
        compare: by(desc((r) => r.goals), (r) => r.matches, desc((r) => r.assists)),
        include: (r) => r.goals > 0,
        empty: "Nobody has scored in this period yet.",
    },
    {
        key: "assists",
        label: "Top assists",
        short: "Assists",
        value: (r) => r.assists,
        unit: (r) => plural(r.assists, "assist"),
        compare: by(desc((r) => r.assists), (r) => r.matches, desc((r) => r.goals)),
        include: (r) => r.assists > 0,
        empty: "No assists in this period yet.",
    },
    {
        key: "keepers",
        label: "Goalkeepers",
        short: "Keepers",
        value: (r) => r.penaltySaves,
        unit: (r) => plural(r.penaltySaves, "save"),
        compare: by(desc((r) => r.penaltySaves), desc((r) => r.cleanSheets), desc((r) => r.matches)),
        include: (r) => (r.playingPosition != null && positionGroup(r.playingPosition) === "GK") || r.penaltySaves > 0,
        empty: "No goalkeepers or penalty saves in this period yet.",
        note: () => "Goalkeepers and anyone who saved a penalty, by penalty saves, then clean sheets.",
    },
    {
        key: "fairplay",
        label: "Fair play",
        short: "Fair play",
        value: (r) => r.yellowCards + r.redCards,
        unit: (r) => plural(r.yellowCards + r.redCards, "card"),
        compare: by(cardWeight, desc((r) => r.matches)),
        include: (r, minMatches) => r.matches >= minMatches,
        empty: "Not enough matches in this period yet.",
        note: (min) => `Fewest cards (a red weighs three yellows), among players with ${min}+ ${plural(min, "match", "matches")}.`,
    },
];

export interface RankedRow {
    row: IRankingRow;
    rank: number;
    tied: boolean;
}

/**
 * A category's list: the server's official order for points, else the category's own order with
 * players level on it sharing a rank.
 */
export const rankFor = (category: CategoryDef, rows: IRankingRow[], minMatches: number): RankedRow[] => {
    if (!category.compare) {
        return rows.map((row) => ({ row, rank: row.rank, tied: row.tied }));
    }
    const compare = category.compare;
    const sorted = rows
        .filter((r) => !category.include || category.include(r, minMatches))
        .sort((a, b) => compare(a, b) || a.playerName.localeCompare(b.playerName));
    const ranked: RankedRow[] = [];
    sorted.forEach((row, i) => {
        const prev = sorted[i - 1];
        const level = prev !== undefined && compare(prev, row) === 0;
        const rank = level ? ranked[i - 1].rank : i + 1;
        if (level) ranked[i - 1].tied = true;
        ranked.push({ row, rank, tied: level });
    });
    return ranked;
};
