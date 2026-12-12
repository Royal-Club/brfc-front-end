import React, { KeyboardEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Spin } from "antd";
import { BarChartOutlined } from "@ant-design/icons";
import { useGetPointsTrendQuery } from "../../state/features/points/pointsSlice";
import { IMonthTrendRow } from "../../state/features/points/pointsTypes";
import { monthLabel } from "./pointsUtils";

export type TrendMetric = "goals" | "assists" | "points";

/** Each measure's line colour: fixed per measure, validated together on the navy panel. */
export const TREND_METRICS: Record<TrendMetric, { label: string; color: string }> = {
    goals: { label: "Goals", color: "#1fae55" },
    assists: { label: "Assists", color: "#3d8bff" },
    points: { label: "Points", color: "#c89010" },
};

const ORDER: TrendMetric[] = ["goals", "assists", "points"];

/**
 * Points run to the hundreds while goals and assists run to the tens, so on one axis the two would
 * lie flat along the bottom. Each scale gets its own lane instead, one over the other on the same
 * months: points above, goals and assists together below.
 */
const LANES: TrendMetric[][] = [["points"], ["goals", "assists"]];

const MONTHS = 6;
const HEIGHT = 176;
const PAD = { top: 26, right: 16, bottom: 20, left: 32 };
const LANE_GAP = 20;

/** A round step for about {@code lines} gridlines over [0, max]: 1, 2 or 5 times a power of ten. */
export const niceStep = (max: number, lines = 4): number => {
    if (max <= 0) return 1;
    const raw = max / lines;
    const power = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? 10 * power;
    return Math.max(1, step);
};

/** The width the chart has to draw in, followed as the panel resizes. */
function useWidth<T extends HTMLElement>(fallback: number) {
    const ref = useRef<T>(null);
    const [width, setWidth] = useState(fallback);
    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        if (el.clientWidth) setWidth(el.clientWidth);
        if (typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver(([entry]) => entry.contentRect.width && setWidth(entry.contentRect.width));
        observer.observe(el);
        return () => observer.disconnect();
    }, []);
    return [ref, width] as const;
}

interface Lane {
    metrics: TrendMetric[];
    top: number;
    height: number;
    max: number;
    ticks: number[];
}

/** The lanes for the measures shown, splitting the height between them (points' a little taller). */
const layLanes = (rows: IMonthTrendRow[], shown: TrendMetric[]): Lane[] => {
    const used = LANES.map((lane) => lane.filter((m) => shown.includes(m))).filter((lane) => lane.length > 0);
    const plotH = HEIGHT - PAD.top - PAD.bottom - (used.length - 1) * LANE_GAP;
    const shares = used.length === 2 ? [0.55, 0.45] : [1];
    let top = PAD.top;
    return used.map((metrics, i) => {
        const height = plotH * shares[i];
        const highest = Math.max(0, ...metrics.flatMap((m) => rows.map((r) => r[m])));
        const lines = height < 44 ? 2 : 3;
        const step = niceStep(highest, lines);
        const max = Math.max(step, Math.ceil(highest / step) * step);
        const lane = { metrics, top, height, max, ticks: Array.from({ length: Math.round(max / step) + 1 }, (_, k) => k * step) };
        top += height + LANE_GAP;
        return lane;
    });
};

/**
 * The club's months as lines: each measure shown, its months along the bottom, the latest points
 * named at their point. Pointing at (or arrowing to) a month shows all its numbers.
 */
function TrendChart({ rows, shown }: { rows: IMonthTrendRow[]; shown: TrendMetric[] }) {
    const [ref, width] = useWidth<HTMLDivElement>(320);
    const [active, setActive] = useState<number | null>(null);
    const shownKey = shown.join();
    useEffect(() => setActive(null), [shownKey]);

    const lanes = layLanes(rows, shown);
    const plotW = Math.max(40, width - PAD.left - PAD.right);
    const last = rows.length - 1;
    const x = (i: number) => PAD.left + (rows.length > 1 ? (plotW * i) / last : plotW / 2);
    const y = (lane: Lane, v: number) => lane.top + lane.height - (lane.height * v) / lane.max;
    const laneOf = (m: TrendMetric) => lanes.find((l) => l.metrics.includes(m))!;
    const pointsOf = (m: TrendMetric) => rows.map((r, i) => [x(i), y(laneOf(m), r[m])] as const);
    const bottom = lanes[lanes.length - 1].top + lanes[lanes.length - 1].height;
    // The headline measure: points when shown, else the first shown. Its latest value is named.
    const lead = shown.includes("points") ? "points" : shown[0];
    const leadPoints = pointsOf(lead);
    const shownInOrder = ORDER.filter((m) => shown.includes(m));
    const names = shownInOrder.map((m) => TREND_METRICS[m].label);

    const pick = (clientX: number, el: Element) => {
        const box = el.getBoundingClientRect();
        const at = ((clientX - box.left) / box.width) * width;
        let best = 0;
        rows.forEach((_, i) => Math.abs(x(i) - at) < Math.abs(x(best) - at) && (best = i));
        setActive(best);
    };
    const onKey = (e: KeyboardEvent) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        const from = active ?? last;
        setActive(Math.min(last, Math.max(0, from + (e.key === "ArrowRight" ? 1 : -1))));
    };

    const callout = `${TREND_METRICS[lead].label}: ${rows[last][lead]}`;
    const calloutW = callout.length * 6.4 + 14;
    const [lx, ly] = leadPoints[last];

    return (
        <div className="pt__chart" ref={ref}>
            <svg
                width={width}
                height={HEIGHT}
                role="img"
                aria-label={`${names.join(", ")} per month, ${monthLabel(rows[0].month)} to ${monthLabel(rows[last].month)}. Arrow keys step through the months.`}
                tabIndex={0}
                onMouseMove={(e) => pick(e.clientX, e.currentTarget)}
                onMouseLeave={() => setActive(null)}
                onKeyDown={onKey}
                onBlur={() => setActive(null)}
            >
                <defs>
                    <linearGradient id="rk-trend-area" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={TREND_METRICS[lead].color} stopOpacity={0.34} />
                        <stop offset="100%" stopColor={TREND_METRICS[lead].color} stopOpacity={0} />
                    </linearGradient>
                </defs>
                {lanes.map((lane) =>
                    lane.ticks.map((t) => (
                        <g key={`${lane.metrics.join()}-${t}`}>
                            <line className={`pt__grid${t === 0 ? " pt__grid--base" : ""}`} x1={PAD.left} x2={width - PAD.right} y1={y(lane, t)} y2={y(lane, t)} />
                            <text className="pt__tick" x={PAD.left - 8} y={y(lane, t) + 3.5} textAnchor="end">
                                {t}
                            </text>
                        </g>
                    )),
                )}
                {rows.map((r, i) => (
                    <text key={r.month} className="pt__tick pt__tick--month" x={x(i)} y={HEIGHT - 5} textAnchor="middle">
                        {monthLabel(r.month, true).split(" ")[0]}
                    </text>
                ))}
                {/* Under the headline measure, a glow down to its lane's floor. */}
                <path
                    d={`${leadPoints.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`).join("")}L${x(last).toFixed(1)} ${y(laneOf(lead), 0)}L${x(0).toFixed(1)} ${y(laneOf(lead), 0)}Z`}
                    fill="url(#rk-trend-area)"
                />
                {active !== null && <line className="pt__cross" x1={x(active)} x2={x(active)} y1={PAD.top - 6} y2={bottom} />}
                {shownInOrder.map((m) => {
                    const pts = pointsOf(m);
                    const { color } = TREND_METRICS[m];
                    return (
                        <g key={m}>
                            <path className="pt__line" d={pts.map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`).join("")} stroke={color} />
                            {pts.map(([px, py], i) => (
                                <circle
                                    key={rows[i].month}
                                    className={`pt__dot${m === lead && i === last ? " pt__dot--last" : ""}${i === active ? " is-on" : ""}`}
                                    cx={px}
                                    cy={py}
                                    r={(m === lead && i === last) || i === active ? 5 : 3.6}
                                    fill={color}
                                    style={{ ["--glow" as string]: color }}
                                />
                            ))}
                        </g>
                    );
                })}
                {/* The latest headline value, on a tag over its point. */}
                {active === null && (
                    <g className="pt__callout" transform={`translate(${Math.min(Math.max(lx - calloutW / 2, PAD.left), width - PAD.right - calloutW).toFixed(1)} ${(ly - 30).toFixed(1)})`}>
                        <rect width={calloutW} height={18} rx={5} />
                        <text x={calloutW / 2} y={12.5} textAnchor="middle">
                            {callout}
                        </text>
                    </g>
                )}
            </svg>
            {active !== null && (
                <div className="pt__tip" style={{ left: Math.min(Math.max(x(active), 70), width - 70), top: PAD.top - 4 }} aria-live="polite">
                    <b>{monthLabel(rows[active].month)}</b>
                    {shownInOrder.map((m) => (
                        <span key={m}>
                            <i style={{ background: TREND_METRICS[m].color }} /> {TREND_METRICS[m].label} {rows[active][m]}
                        </span>
                    ))}
                    <small>
                        {rows[active].matches} {rows[active].matches === 1 ? "match" : "matches"}
                    </small>
                </div>
            )}
            {/* The same numbers as a table, for screen readers. */}
            <table className="rk-sr">
                <caption>{names.join(", ")} per month</caption>
                <thead>
                    <tr>
                        <th scope="col">Month</th>
                        {shownInOrder.map((m) => (
                            <th key={m} scope="col">
                                {TREND_METRICS[m].label}
                            </th>
                        ))}
                        <th scope="col">Matches</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((r) => (
                        <tr key={r.month}>
                            <th scope="row">{monthLabel(r.month)}</th>
                            {shownInOrder.map((m) => (
                                <td key={m}>{r[m]}</td>
                            ))}
                            <td>{r.matches}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

/** The club's goals, assists and points over the last six months, ending with the month on show. */
export default function PerformanceTrend({ month }: { month: string }) {
    const [shown, setShown] = useState<TrendMetric[]>(ORDER);
    const { data, isLoading, isError } = useGetPointsTrendQuery({ to: month, months: MONTHS });
    const rows = data ?? [];
    // Each chip shows or hides its line; the last line shown stays.
    const toggle = (m: TrendMetric) =>
        setShown((now) => (now.includes(m) ? (now.length > 1 ? now.filter((k) => k !== m) : now) : ORDER.filter((k) => k === m || now.includes(k))));

    return (
        <section className="rk-panel pt" aria-label="Performance trend">
            <div className="rk-phead">
                <BarChartOutlined className="rk-gold" aria-hidden />
                <h2>Performance Trend</h2>
                <span className="rk-phead__meta pt__chips" role="group" aria-label="Lines shown">
                    {ORDER.map((key) => (
                        <button
                            key={key}
                            type="button"
                            className={`pt__chip pt__chip--${key}${shown.includes(key) ? " is-on" : ""}`}
                            aria-pressed={shown.includes(key)}
                            onClick={() => toggle(key)}
                            style={{ ["--chip" as string]: TREND_METRICS[key].color }}
                        >
                            <i aria-hidden />
                            {TREND_METRICS[key].label}
                        </button>
                    ))}
                </span>
            </div>
            {isLoading ? (
                <div className="rk-empty">
                    <Spin size="small" />
                </div>
            ) : isError ? (
                <div className="rk-empty">Couldn't load the trend.</div>
            ) : rows.length === 0 ? (
                <div className="rk-empty">No months to show yet.</div>
            ) : (
                <TrendChart rows={rows} shown={shown} />
            )}
        </section>
    );
}
