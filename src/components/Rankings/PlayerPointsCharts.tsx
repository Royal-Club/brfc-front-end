import React from "react";
import { Tooltip } from "antd";
import { IMonthPointsRow, IPointBreakdownLine } from "../../state/features/points/pointsTypes";
import { currentClubMonth, monthLabel, shiftMonth, signed } from "./pointsUtils";

const MAX_MONTHS = 12;
const MIN_MONTHS = 6;

/** The months to draw: up to a year back from now, every month present even when it scored nothing. */
const monthRange = (rows: IMonthPointsRow[]): string[] => {
    const now = currentClubMonth();
    const first = rows.reduce((min, r) => (r.month < min ? r.month : min), now);
    const months: string[] = [];
    for (let m = now; months.length < MAX_MONTHS; m = shiftMonth(m, -1)) {
        if (m < first && months.length >= MIN_MONTHS) break;
        months.unshift(m);
    }
    return months;
};

/**
 * Points month by month, oldest on the left: one column each, the chosen month brightest. Only the
 * chosen month and the best one carry their number; hovering any column gives its numbers, and a
 * column opens its month. The plot takes the height its panel gives it.
 */
export function MonthlyPointsChart({
    rows,
    selected,
    onSelect,
}: {
    rows: IMonthPointsRow[];
    selected: string;
    onSelect: (month: string) => void;
}) {
    const byMonth = new Map(rows.map((r) => [r.month, r]));
    const months = monthRange(rows);
    const pointsIn = (m: string) => byMonth.get(m)?.points ?? 0;
    const max = Math.max(1, ...months.map(pointsIn));
    const best = months.find((m) => pointsIn(m) === max && pointsIn(m) > 0);
    return (
        <div className="rk-chart">
            <div className="rk-chart__plot">
                <div className="rk-chart__grid" aria-hidden>
                    <span style={{ bottom: "100%" }} />
                    <span style={{ bottom: "50%" }} />
                </div>
                {months.map((m) => {
                    const row = byMonth.get(m);
                    const points = row?.points ?? 0;
                    const on = m === selected;
                    const detail = row
                        ? `${monthLabel(m)}: ${points} pts · ${row.matches} ${row.matches === 1 ? "match" : "matches"} · ${row.motmAwards} MOTM`
                        : `${monthLabel(m)}: no matches`;
                    return (
                        <Tooltip key={m} title={detail} mouseEnterDelay={0}>
                            <button
                                type="button"
                                className={`rk-chart__col${on ? " is-on" : ""}`}
                                aria-pressed={on}
                                aria-label={detail}
                                onClick={() => onSelect(m)}
                            >
                                <span
                                    className="rk-chart__bar"
                                    data-testid="chart-bar"
                                    style={{ height: `${(Math.max(0, points) / max) * 100}%` }}
                                >
                                    {(on || m === best) && (
                                        <span className="rk-chart__val" data-testid="chart-value">
                                            {points}
                                        </span>
                                    )}
                                </span>
                            </button>
                        </Tooltip>
                    );
                })}
            </div>
            <div className="rk-chart__axis" aria-hidden>
                {months.map((m) => (
                    <span key={m} className={m === selected ? "is-on" : undefined}>
                        {monthLabel(m, true).slice(0, 3)}
                    </span>
                ))}
            </div>
        </div>
    );
}

/** Where points come from. Validated as a set on the navy surface (dataviz palette, dark steps 1-4). */
const SOURCES: Array<{ label: string; color: string; keys: string[] }> = [
    { label: "Match & team", color: "#338ced", keys: ["PARTICIPATION", "WIN", "DRAW", "CLEAN_SHEET"] },
    { label: "Goals", color: "#e76624", keys: ["GOAL"] },
    { label: "Assists", color: "#00a888", keys: ["ASSIST"] },
    { label: "Bonuses", color: "#d28e05", keys: ["HAT_TRICK", "PENALTY_SAVE", "MOTM"] },
];
const DEDUCTIONS = ["YELLOW_CARD", "RED_CARD", "OWN_GOAL"];

const pointsOf = (lines: IPointBreakdownLine[], keys: string[]) =>
    lines.filter((l) => keys.includes(l.key)).reduce((sum, l) => sum + l.points, 0);

/** The points earned split by source in one bar, with the deductions beside them as a figure. */
export function PointsShare({ lines }: { lines: IPointBreakdownLine[] }) {
    const parts = SOURCES.map((s) => ({ ...s, points: pointsOf(lines, s.keys) }));
    const earned = parts.reduce((sum, p) => sum + p.points, 0);
    const deducted = pointsOf(lines, DEDUCTIONS);
    if (earned === 0 && deducted === 0) {
        return <div className="rk-empty">No points in this period.</div>;
    }
    const pct = (points: number) => (earned > 0 ? Math.round((points / earned) * 100) : 0);
    return (
        <div className="rk-share">
            <div className="rk-share__bar" role="img" aria-label={parts.map((p) => `${p.label} ${p.points}`).join(", ")}>
                {parts
                    .filter((p) => p.points > 0)
                    .map((p) => (
                        <Tooltip key={p.label} title={`${p.label}: ${p.points} pts (${pct(p.points)}%)`} mouseEnterDelay={0}>
                            <span className="rk-share__seg" style={{ flex: p.points, background: p.color }} />
                        </Tooltip>
                    ))}
            </div>
            <ul className="rk-share__legend">
                {parts.map((p) => (
                    <li key={p.label}>
                        <span className="rk-share__swatch" style={{ background: p.color }} aria-hidden />
                        <span>{p.label}</span>
                        <b>{signed(p.points)}</b>
                        <span className="rk-faint">{pct(p.points)}%</span>
                    </li>
                ))}
                <li>
                    <span aria-hidden />
                    <span>Cards and own goals</span>
                    <b className={deducted < 0 ? "rk-neg" : undefined}>{signed(deducted)}</b>
                    <span />
                </li>
                <li>
                    <span aria-hidden />
                    <b style={{ textAlign: "left" }}>Total</b>
                    <b className="rk-gold">{earned + deducted}</b>
                    <span />
                </li>
            </ul>
        </div>
    );
}
