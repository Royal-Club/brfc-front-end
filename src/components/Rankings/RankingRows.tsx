import React, { ReactNode } from "react";
import { Avatar } from "antd";
import { IRankingRow, MonthlyAwardStatus } from "../../state/features/points/pointsTypes";
import { positionLabel } from "../../utils/playerStatsUtils";
import { CategoryDef, RankedRow, RankingCategory } from "./pointsUtils";

/** Initials for a player with no photo. */
export const initials = (name: string) =>
    name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase())
        .join("");

/**
 * A face without the lightbox PlayerAvatar adds: these sit inside buttons that open the player's
 * points, and a second click target inside a button is neither valid nor usable.
 */
export function Face({ src, name, size }: { src?: string; name: string; size: number }) {
    return (
        <Avatar src={src} size={size} alt={name} style={{ background: "#24365C", color: "#D8BC84", fontWeight: 700 }}>
            {initials(name)}
        </Avatar>
    );
}

const STATUS_LABEL: Record<MonthlyAwardStatus | "NONE", string> = {
    DRAFT: "Draft",
    NEEDS_DECISION: "Needs a decision",
    PUBLISHED: "Published",
    NONE: "Not calculated",
};

export function AwardStatus({ status }: { status: MonthlyAwardStatus | null }) {
    const key = status ?? "NONE";
    return <span className={`rk-award__status rk-status--${key}`}>{STATUS_LABEL[key]}</span>;
}

export const Chip = ({ label, value, muted }: { label: string; value: ReactNode; muted?: boolean }) => (
    <span className={`rk-chip${muted ? " rk-chip--muted" : ""}`}>
        <span className="rk-faint">{label}</span>
        {value}
    </span>
);

const record = (r: IRankingRow) => `${r.wins}W ${r.draws}D ${r.losses}L`;

/** The few numbers beside each row that explain its place in that list. */
const chipsFor = (category: RankingCategory, r: IRankingRow): Array<[string, ReactNode]> => {
    switch (category) {
        case "points":
            return [
                ["G", r.goals],
                ["A", r.assists],
                ["MOTM", r.motmAwards],
                ["CS", r.cleanSheets],
            ];
        case "motm":
            return [
                ["Pts", r.points],
                ["G", r.goals],
                ["A", r.assists],
            ];
        case "goals":
            return [
                ["Hat-tricks", r.hatTricks],
                ["Per match", r.matches ? (r.goals / r.matches).toFixed(2) : "0"],
                ["A", r.assists],
            ];
        case "assists":
            return [
                ["Per match", r.matches ? (r.assists / r.matches).toFixed(2) : "0"],
                ["G", r.goals],
            ];
        case "keepers":
            return [
                ["Clean sheets", r.cleanSheets],
                ["Pts", r.points],
            ];
        case "fairplay":
            return [
                ["Yellow", r.yellowCards],
                ["Red", r.redCards],
            ];
        default:
            return [];
    }
};

interface Props {
    category: CategoryDef;
    rows: RankedRow[];
    photos: Record<number, string | undefined>;
    /** The signed-in player, highlighted where they appear. */
    meId?: number;
    onOpen: (playerId: number) => void;
    limit?: number;
    /** Narrow lists (a side panel) leave out the tie tags, which would crowd out the name. */
    compact?: boolean;
}

/** A leaderboard: one dense row per player, best first. */
export default function RankingRows({ category, rows, photos, meId, onOpen, limit, compact }: Props) {
    const shown = limit ? rows.slice(0, limit) : rows;
    return (
        <ol className="rk-rows" aria-label={category.label}>
            {shown.map(({ row, rank, tied }) => {
                const value = category.value(row);
                const settled = !compact && row.adminOrder != null && category.key === "points";
                return (
                    <li key={`${row.playerId ?? row.playerName}-${row.position}`}>
                        <button
                            type="button"
                            className={`rk-row${row.playerId != null && row.playerId === meId ? " is-me" : ""}`}
                            disabled={row.playerId == null}
                            onClick={() => row.playerId != null && onOpen(row.playerId)}
                            aria-label={`${tied ? "Joint " : ""}${rank}. ${row.playerName}, ${value} ${category.unit(row)}`}
                        >
                            <span className={`rk-rank${rank <= 3 ? ` rk-rank--${rank}` : ""}`}>{rank}</span>
                            <Face src={row.playerId != null ? photos[row.playerId] : undefined} name={row.playerName} size={32} />
                            <span className="rk-who">
                                <b>
                                    {row.playerName}
                                    {tied && !compact && (
                                        <span className="rk-tie" title="Level on every rule">
                                            Level
                                        </span>
                                    )}
                                    {settled && (
                                        <span className="rk-tie" title="Level on every rule; an admin decided the order">
                                            Tie-break
                                        </span>
                                    )}
                                </b>
                                <small>
                                    {[row.playingPosition ? positionLabel(row.playingPosition) : null, `${row.matches} ${row.matches === 1 ? "match" : "matches"}`, record(row)]
                                        .filter(Boolean)
                                        .join(" · ")}
                                </small>
                            </span>
                            <span className="rk-chips">
                                {chipsFor(category.key, row).map(([label, v]) => (
                                    <Chip key={label} label={label} value={v} muted={v === 0} />
                                ))}
                            </span>
                            <span className="rk-val">
                                <b>{value}</b>
                                <small>{category.unit(row)}</small>
                            </span>
                        </button>
                    </li>
                );
            })}
        </ol>
    );
}
