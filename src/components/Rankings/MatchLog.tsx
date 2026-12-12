import React, { useId, useMemo, useState } from "react";
import { StarFilled } from "@ant-design/icons";
import { IMatchPointsRow, MatchResult } from "../../state/features/points/pointsTypes";
import { getMatchDateParts } from "../../utils/matchTime";
import { Chip } from "./RankingRows";
import { PointBreakdown } from "./PointBreakdown";
import { MatchMonthGroup, groupMatchesByMonth, leadingMonths, monthLabel } from "./pointsUtils";

/** Short names for a match's scoring lines; the result itself is shown by the W/D/L mark. */
const LINE_SHORT: Record<string, string> = {
    CLEAN_SHEET: "CS",
    GOAL: "G",
    ASSIST: "A",
    HAT_TRICK: "Hat-trick",
    PENALTY_SAVE: "Pen save",
    MOTM: "MOTM",
    YELLOW_CARD: "YC",
    RED_CARD: "RC",
    OWN_GOAL: "OG",
};

/** Lines that happen at most once a match: a tick says more than a count of one. */
const ONCE = new Set(["CLEAN_SHEET", "MOTM"]);

const RESULT_MARK: Record<MatchResult, string> = { WIN: "W", DRAW: "D", LOSS: "L" };

/** Matches shown before "Show all": whole months from the newest, at least this many matches. */
export const PREVIEW_MATCHES = 8;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A month's title row: its name, then how many matches, the record and the points they made. */
function MonthHead({ group, id }: { group: MatchMonthGroup; id: string }) {
    return (
        <div className="rk-log__mhead">
            <h3 id={id}>{monthLabel(group.month)}</h3>
            <span className="rk-log__mmeta">
                {plural(group.matches.length, "match", "matches")}
                <span className="rk-log__rec" aria-hidden>
                    <i className="is-win">{group.wins}W</i>
                    <i>{group.draws}D</i>
                    <i className="is-loss">{group.losses}L</i>
                </span>
                <span className="rk-sr">
                    : {plural(group.wins, "win")}, {plural(group.draws, "draw")}, {plural(group.losses, "loss", "losses")}
                </span>
            </span>
            <span className="rk-log__mpts">
                <b>{group.points}</b> pts
            </span>
        </div>
    );
}

/** One match: a row that opens on its point breakdown and a way into the match. */
function MatchLogRow({
    match,
    open,
    onToggle,
    onOpenMatch,
}: {
    match: IMatchPointsRow;
    open: boolean;
    onToggle: () => void;
    onOpenMatch: () => void;
}) {
    const date = getMatchDateParts(match.matchDate);
    const shootout = match.teamPenalties != null && match.opponentPenalties != null;
    const order = match.matchOrder ? `Match ${match.matchOrder}` : null;
    const chips = match.breakdown.filter((l) => LINE_SHORT[l.key] && l.count > 0);
    return (
        <li className={open ? "is-open" : undefined}>
            <button type="button" className="rk-log__row" aria-expanded={open} onClick={onToggle}>
                <span className="rk-log__date">
                    <b>
                        {date?.day} {date?.month}
                    </b>
                    <small>{date?.weekday}</small>
                </span>
                <span className="rk-who rk-log__match">
                    <b>
                        <span className={`rk-res rk-res--${match.result}`} aria-label={match.result.toLowerCase()}>
                            {RESULT_MARK[match.result]}
                        </span>
                        {match.teamScore}–{match.opponentScore}
                        {shootout ? ` (${match.teamPenalties}–${match.opponentPenalties} pens)` : ""} vs {match.opponentName ?? "—"}
                        {match.motm && <StarFilled className="rk-motm-star" style={{ marginLeft: 6 }} aria-label="Man of the Match" />}
                    </b>
                    {/* A narrow row has no room for the competition and team columns: they come under the match. */}
                    <small className="rk-log__sub">{[match.teamName, match.tournamentName, order].filter(Boolean).join(" · ")}</small>
                </span>
                <span className="rk-who rk-log__comp">
                    <b>{match.tournamentName ?? "—"}</b>
                    {order && <small>{order}</small>}
                </span>
                <span className="rk-log__team">{match.teamName}</span>
                <span className="rk-chips rk-log__chips">
                    {chips.map((l) => (
                        <Chip key={l.key} label={LINE_SHORT[l.key]} value={ONCE.has(l.key) ? "✓" : l.count} />
                    ))}
                </span>
                <span className="rk-val">
                    <b>{match.totalPoints}</b>
                    <small>pts</small>
                </span>
            </button>
            {open && (
                <div className="rk-log__more">
                    <div className="rk-log__break">
                        <PointBreakdown lines={match.breakdown} />
                    </div>
                    <button type="button" className="rk-link" onClick={onOpenMatch}>
                        Open the match
                    </button>
                </div>
            )}
        </li>
    );
}

/**
 * A player's matches as a log, newest first, under a title row for each month. A long log shows its
 * latest months and folds the rest behind "Show all".
 */
export function MatchLog({
    matches,
    emptyText,
    onOpenMatch,
}: {
    matches: IMatchPointsRow[];
    emptyText: string;
    onOpenMatch: (matchId: number) => void;
}) {
    const idBase = useId();
    const [openId, setOpenId] = useState<number | null>(null);
    const [showAll, setShowAll] = useState(false);
    const groups = useMemo(() => groupMatchesByMonth(matches), [matches]);
    const preview = useMemo(() => leadingMonths(groups, PREVIEW_MATCHES), [groups]);

    if (groups.length === 0) {
        return <div className="rk-empty">{emptyText}</div>;
    }

    const shown = showAll ? groups : preview;
    const folded = groups.slice(preview.length);
    const foldedMatches = folded.reduce((n, g) => n + g.matches.length, 0);

    return (
        <div className="rk-log">
            <div className="rk-log__cols" aria-hidden>
                <span>Date</span>
                <span>Match</span>
                <span>Competition</span>
                <span>Team</span>
                <span>Contributions</span>
                <span>Pts</span>
            </div>
            {shown.map((group) => (
                <div key={group.month} className="rk-log__month" role="group" aria-labelledby={`${idBase}-${group.month}`}>
                    <MonthHead group={group} id={`${idBase}-${group.month}`} />
                    <ul className="rk-log__rows">
                        {group.matches.map((m) => (
                            <MatchLogRow
                                key={m.matchId}
                                match={m}
                                open={openId === m.matchId}
                                onToggle={() => setOpenId(openId === m.matchId ? null : m.matchId)}
                                onOpenMatch={() => onOpenMatch(m.matchId)}
                            />
                        ))}
                    </ul>
                </div>
            ))}
            {folded.length > 0 && (
                <div className="rk-log__foot">
                    <button type="button" className="rk-log__more-btn" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
                        {showAll ? "Show fewer matches" : `Show all ${plural(matches.length, "match", "matches")}`}
                    </button>
                    {!showAll && (
                        <span className="rk-faint">
                            {plural(foldedMatches, "more match", "more matches")} from {plural(folded.length, "earlier month")}
                        </span>
                    )}
                </div>
            )}
        </div>
    );
}
