import { positionCode, positionGroup, PositionGroup } from "../../utils/playerStatsUtils";

/**
 * Where a squad player plays in this match. The keeper picked for it is in goal whatever their
 * profile says; everyone else plays the position on their own profile (undefined when unset).
 */
export const matchPosition = (p: { playingPosition?: string; preferredPosition?: string }) =>
    p.playingPosition === "GOALKEEPER" ? "GOALKEEPER" : p.preferredPosition;

const LINE_ORDER: Record<PositionGroup, number> = { GK: 0, DEF: 1, MID: 2, FWD: 3 };

/** Keeper, defence, midfield, attack, then players with no position: team-sheet order. */
export const lineRank = (p: { playingPosition?: string; preferredPosition?: string }) => {
    const position = matchPosition(p);
    return positionCode(position) ? LINE_ORDER[positionGroup(position)] : 4;
};

/**
 * Team-sheet order: keeper, defence, midfield, attack, then anyone without a position. The captain
 * leads their line, and the rest go by name so a player still finds themself fast.
 */
export const sheetOrder = <
    P extends { playingPosition?: string; preferredPosition?: string; isCaptain?: boolean; playerName?: string },
>(
    players: P[]
): P[] =>
    [...players].sort(
        (a, b) =>
            lineRank(a) - lineRank(b) ||
            Number(Boolean(b.isCaptain)) - Number(Boolean(a.isCaptain)) ||
            (a.playerName || "").localeCompare(b.playerName || "")
    );

/** Kit colours handed out by team id, so a squad keeps its colour wherever it appears. */
const TEAM_COLORS = ["#C6A15B", "#4C8DFF", "#2E9E5B", "#E5484D", "#8E6CEF", "#14B8A6", "#F59E0B", "#EC4899"];

export const teamColor = (teamId: number) => TEAM_COLORS[Math.abs(teamId) % TEAM_COLORS.length];

/**
 * Two letters for a player or team with no picture. Skips abbreviated prefixes ("Md.") and
 * nicknames in brackets, so "Md. Farhad Hossain" reads FH rather than MF.
 */
export const initialsOf = (name?: string): string => {
    const parts = (name || "").trim().split(/\s+/).filter(Boolean);
    const core = parts.filter((p) => !p.endsWith(".") && !p.startsWith("("));
    return (core.length ? core : parts)
        .slice(0, 2)
        .map((p) => p.charAt(0).toUpperCase())
        .join("");
};
