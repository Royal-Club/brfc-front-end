import React, { CSSProperties, ReactNode, useState } from "react";
import { IRankingRow } from "../../state/features/points/pointsTypes";
import { positionLabel } from "../../utils/playerStatsUtils";
import { Face } from "./RankingRows";
import { CategoryDef, MEDAL_COLOR, RankedRow, RankingCategory } from "./pointsUtils";

/**
 * One number column. Tier 0 always shows; tier 1 once the panel has room for it; tier 2 only on a
 * wide panel, so a big screen shows more of the numbers instead of a wider gap.
 */
interface RankColumn {
    label: string;
    /** Spelled out: the header's tooltip and what a screen reader says. */
    title: string;
    value: (r: IRankingRow) => ReactNode;
    tier: 0 | 1 | 2;
}

const col = (label: string, title: string, value: (r: IRankingRow) => ReactNode, tier: 0 | 1 | 2): RankColumn => ({
    label,
    title,
    value,
    tier,
});

const perMatch = (n: number, matches: number) => (matches ? (n / matches).toFixed(2) : "0.00");

const MP = (tier: 0 | 1 | 2) => col("MP", "Matches played", (r) => r.matches, tier);
const RECORD = [col("W", "Wins", (r) => r.wins, 2), col("D", "Draws", (r) => r.draws, 2), col("L", "Losses", (r) => r.losses, 2)];

/** The numbers each list shows beside its own, the one it is ordered by. */
const COLUMNS: Record<RankingCategory, RankColumn[]> = {
    points: [
        MP(1),
        ...RECORD,
        col("CS", "Clean sheets", (r) => r.cleanSheets, 2),
        col("G", "Goals", (r) => r.goals, 0),
        col("A", "Assists", (r) => r.assists, 0),
        col("MOTM", "Man of the Match awards", (r) => r.motmAwards, 0),
        col("Cards", "Yellow and red cards", (r) => r.yellowCards + r.redCards, 2),
        col("Pts/M", "Points per match", (r) => perMatch(r.points, r.matches), 2),
    ],
    motm: [
        MP(0),
        col("G", "Goals", (r) => r.goals, 1),
        col("A", "Assists", (r) => r.assists, 1),
        ...RECORD,
        col("Pts", "Points", (r) => r.points, 1),
    ],
    goals: [
        MP(0),
        col("Per match", "Goals per match", (r) => perMatch(r.goals, r.matches), 1),
        col("Hat-tricks", "Hat-tricks", (r) => r.hatTricks, 1),
        col("A", "Assists", (r) => r.assists, 2),
        col("Pts", "Points", (r) => r.points, 2),
    ],
    assists: [
        MP(0),
        col("Per match", "Assists per match", (r) => perMatch(r.assists, r.matches), 1),
        col("G", "Goals", (r) => r.goals, 1),
        col("Pts", "Points", (r) => r.points, 2),
    ],
    keepers: [MP(1), ...RECORD, col("CS", "Clean sheets", (r) => r.cleanSheets, 0), col("Pts", "Points", (r) => r.points, 1)],
    fairplay: [
        MP(0),
        col("Yellow", "Yellow cards", (r) => r.yellowCards, 1),
        col("Red", "Red cards", (r) => r.redCards, 1),
        col("OG", "Own goals", (r) => r.ownGoals, 2),
        col("Pts", "Points", (r) => r.points, 2),
    ],
};

/** The heading of the column a list is ordered by. */
const MAIN_LABEL: Record<RankingCategory, string> = {
    points: "Points",
    motm: "MOTM",
    goals: "Goals",
    assists: "Assists",
    keepers: "Saves",
    fairplay: "Cards",
};

const medal = (rank: number): CSSProperties => ({
    ["--medal" as string]: MEDAL_COLOR[rank - 1] ?? "transparent",
});

interface Props {
    category: CategoryDef;
    rows: RankedRow[];
    photos: Record<number, string | undefined>;
    /** The signed-in player, highlighted where they appear. */
    meId?: number;
    onOpen: (playerId: number) => void;
    /** Show this many, with a button for the rest. */
    limit?: number;
}

/** A leaderboard as a table: rank, player, the numbers behind the place, and the one that decides it. */
export default function RankTable({ category, rows, photos, meId, onOpen, limit }: Props) {
    const [all, setAll] = useState(false);
    const columns = COLUMNS[category.key];
    const count = (tier: number) => columns.filter((c) => c.tier <= tier).length;
    // The grid takes as many number columns as the panel's width shows.
    const sizes = {
        ["--c0" as string]: count(0),
        ["--c1" as string]: count(1),
        ["--c2" as string]: count(2),
    } as CSSProperties;
    const shown = limit && !all ? rows.slice(0, limit) : rows;

    return (
        <>
            <div className="rk-tb" style={sizes}>
                {/* Column names for the eye; each row's button reads out its own numbers. */}
                <div className="rk-tb__row rk-tb__head" aria-hidden>
                    <span>#</span>
                    <span>Player</span>
                    {columns.map((c) => (
                        <span key={c.label} className={`rk-tb__t${c.tier}`} title={c.title}>
                            {c.label}
                        </span>
                    ))}
                    <span className="rk-tb__main">{MAIN_LABEL[category.key]}</span>
                </div>
                <ol className="rk-tb__list" aria-label={category.label}>
                    {shown.map(({ row, rank, tied }) => {
                        const value = category.value(row);
                        const decided = category.key === "points" && row.adminOrder != null;
                        return (
                            <li key={`${row.playerId ?? row.playerName}-${row.position}`}>
                                <button
                                    type="button"
                                    className={`rk-tb__row${row.playerId != null && row.playerId === meId ? " is-me" : ""}`}
                                    disabled={row.playerId == null}
                                    onClick={() => row.playerId != null && onOpen(row.playerId)}
                                    aria-label={[
                                        `${tied ? "Joint " : ""}${rank}. ${row.playerName}: ${value} ${category.unit(row)}`,
                                        ...columns.map((c) => `${c.title} ${c.value(row)}`),
                                    ].join(", ")}
                                >
                                    <span>
                                        {rank <= 3 ? (
                                            <span className="rk-medal-badge rk-medal-badge--lg" style={medal(rank)}>
                                                {rank}
                                            </span>
                                        ) : (
                                            <span className="rk-tb__n">{rank}</span>
                                        )}
                                    </span>
                                    <span className="rk-tb__who">
                                        <Face
                                            src={row.playerId != null ? photos[row.playerId] : undefined}
                                            name={row.playerName}
                                            size={34}
                                        />
                                        <span className="rk-who">
                                            <b>
                                                {row.playerName}
                                                {tied && (
                                                    <span className="rk-tie" title="Level on every rule">
                                                        Level
                                                    </span>
                                                )}
                                                {decided && (
                                                    <span className="rk-tie" title="Level on every rule; an admin decided the order">
                                                        Tie-break
                                                    </span>
                                                )}
                                            </b>
                                            <small>
                                                {row.playingPosition
                                                    ? positionLabel(row.playingPosition)
                                                    : `${row.wins}W ${row.draws}D ${row.losses}L`}
                                            </small>
                                        </span>
                                    </span>
                                    {columns.map((c) => {
                                        const v = c.value(row);
                                        return (
                                            <span key={c.label} className={`rk-tb__t${c.tier}${v === 0 ? " rk-tb__zero" : ""}`}>
                                                {v}
                                            </span>
                                        );
                                    })}
                                    <span className="rk-tb__main">{value}</span>
                                </button>
                            </li>
                        );
                    })}
                </ol>
            </div>
            {limit && rows.length > limit && (
                <div className="rk-award__foot">
                    <button type="button" className="rk-link" onClick={() => setAll((v) => !v)}>
                        {all ? `Top ${limit} only` : `All ${rows.length} players`}
                    </button>
                </div>
            )}
        </>
    );
}
