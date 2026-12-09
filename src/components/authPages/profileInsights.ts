import {
    IPlayerMatchHistory,
    IPlayerStatistics,
    IPlayerStatisticsData,
} from "../../state/features/statistics/statisticsTypes";

/**
 * Fewest appearances before a per-match rate is ranked. Below this a couple of lucky matches would
 * put someone at the top of the club.
 */
export const MIN_APPS_TO_RANK_RATES = 5;

export interface ClubRank {
    /** 1 for the best. Players level on the value share a place. */
    rank: number;
    /** How many players were ranked. */
    of: number;
    /** The share of ranked players this one is level with or ahead of, 0 to 1, for a meter. */
    share: number;
}

/** Where a value stands among others: competition ranking, so players level share a place. */
export const rankAmong = (values: number[], mine: number): ClubRank | null => {
    if (values.length === 0) return null;
    const ahead = values.filter(value => value > mine).length;
    return { rank: ahead + 1, of: values.length, share: (values.length - ahead) / values.length };
};

export type CareerStat = keyof Pick<IPlayerStatistics, "matchesPlayed" | "goalsScored" | "assists" | "goalsAndAssists">;

const statsOf = (club: IPlayerStatisticsData[], playerId: number) =>
    club.find(row => row.playerId === playerId)?.statistics;

/** Their place on a career total among everyone who has played. Nothing for a total of zero. */
export const totalRank = (club: IPlayerStatisticsData[], playerId: number, stat: CareerStat): ClubRank | null => {
    const mine = statsOf(club, playerId);
    if (!mine?.matchesPlayed || !mine[stat]) return null;
    const values = club.filter(row => row.statistics.matchesPlayed > 0).map(row => row.statistics[stat]);
    return rankAmong(values, mine[stat]);
};

/**
 * Their place on a per-match rate among players with enough appearances for a rate to mean
 * something. Nothing until they have that many themselves.
 */
export const rateRank = (club: IPlayerStatisticsData[], playerId: number, stat: CareerStat): ClubRank | null => {
    const mine = statsOf(club, playerId);
    if (!mine || mine.matchesPlayed < MIN_APPS_TO_RANK_RATES) return null;
    const rates = club
        .filter(row => row.statistics.matchesPlayed >= MIN_APPS_TO_RANK_RATES)
        .map(row => row.statistics[stat] / row.statistics.matchesPlayed);
    return rankAmong(rates, mine[stat] / mine.matchesPlayed);
};

/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th … 21st. */
export const ordinal = (n: number) => {
    const teen = n % 100 >= 11 && n % 100 <= 13;
    const suffix = teen ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th";
    return `${n}${suffix}`;
};

export interface UnbeatenRun {
    length: number;
    first: IPlayerMatchHistory;
    last: IPlayerMatchHistory;
}

export interface Highlights {
    /** The match with the most goals plus assists; more goals wins a tie, then the later match. */
    bestMatch?: IPlayerMatchHistory;
    /** The widest winning margin; more goals scored wins a tie, then the later match. */
    biggestWin?: IPlayerMatchHistory;
    /** The longest run without a defeat; the later run wins a tie. */
    unbeaten?: UnbeatenRun;
    /** Matches with at least one goal. */
    scoredIn: number;
    /** Matches with exactly two goals. */
    braces: number;
    /** Matches with three goals or more. */
    hatTricks: number;
}

export interface CurrentRun {
    /** Unbeaten counts wins and draws together; losing counts defeats. */
    kind: "unbeaten" | "losing";
    length: number;
    /** The latest match's result, for a run of one. */
    latest: IPlayerMatchHistory["result"];
}

/** The run they are on now, from a match log given newest first. */
export const currentRun = (newestFirst: IPlayerMatchHistory[]): CurrentRun | null => {
    const latest = newestFirst[0];
    if (!latest) return null;
    const losing = latest.result === "LOSS";
    let length = 0;
    while (length < newestFirst.length && (newestFirst[length].result === "LOSS") === losing) length += 1;
    return { kind: losing ? "losing" : "unbeaten", length, latest: latest.result };
};

/** "Unbeaten in 4", "Lost 2 in a row", or for a run of one, how the latest match went. */
export const runLabel = (run: CurrentRun) => {
    if (run.length === 1) return { WIN: "Won last match", DRAW: "Drew last match", LOSS: "Lost last match" }[run.latest];
    return run.kind === "unbeaten" ? `Unbeaten in ${run.length}` : `Lost ${run.length} in a row`;
};

const involvement = (match: IPlayerMatchHistory) => (match.goalsScored ?? 0) + (match.assists ?? 0);
const margin = (match: IPlayerMatchHistory) => match.teamScore - match.opponentScore;

/** A career's records, from a match log given newest first. */
export const highlightsOf = (newestFirst: IPlayerMatchHistory[]): Highlights => {
    let bestMatch: IPlayerMatchHistory | undefined;
    let biggestWin: IPlayerMatchHistory | undefined;
    let scoredIn = 0;
    let braces = 0;
    let hatTricks = 0;

    // Newest first, so a strict "better than" keeps the later of two equal matches.
    for (const match of newestFirst) {
        const goals = match.goalsScored ?? 0;
        if (goals > 0) scoredIn += 1;
        if (goals === 2) braces += 1;
        if (goals >= 3) hatTricks += 1;

        if (
            involvement(match) > 0 &&
            (!bestMatch ||
                involvement(match) > involvement(bestMatch) ||
                (involvement(match) === involvement(bestMatch) && goals > (bestMatch.goalsScored ?? 0)))
        ) {
            bestMatch = match;
        }
        if (
            margin(match) > 0 &&
            (!biggestWin ||
                margin(match) > margin(biggestWin) ||
                (margin(match) === margin(biggestWin) && match.teamScore > biggestWin.teamScore))
        ) {
            biggestWin = match;
        }
    }

    // Runs read oldest first; "at least as long" lets the later of two equal runs win.
    let unbeaten: UnbeatenRun | undefined;
    let length = 0;
    let first: IPlayerMatchHistory | undefined;
    for (const match of [...newestFirst].reverse()) {
        if (match.result === "LOSS") {
            length = 0;
            continue;
        }
        if (length === 0) first = match;
        length += 1;
        if (!unbeaten || length >= unbeaten.length) unbeaten = { length, first: first!, last: match };
    }

    return { bestMatch, biggestWin, unbeaten, scoredIn, braces, hatTricks };
};
