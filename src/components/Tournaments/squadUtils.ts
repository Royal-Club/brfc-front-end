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
