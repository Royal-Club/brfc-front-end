import React, { ReactNode, useState } from "react";
import { Spin } from "antd";
import { BarChartOutlined } from "@ant-design/icons";
import goalArt from "../../assets/rankings/team-goal.jpg";
import { useGetRankingsQuery } from "../../state/features/points/pointsSlice";
import { IPointBreakdownLine } from "../../state/features/points/pointsTypes";
import { BallIcon, BootIcon, TrophyIcon } from "./SportIcons";

/**
 * The season's three headline numbers, each also a share of the season's points. Colours are
 * fixed per measure, in this order, and validated for colour-blind readers on the navy panel (the
 * same three as the trend's lines).
 */
export const HIGHLIGHTS: Array<{ key: string; label: string; color: string; rules: string[]; counts: string; icon: ReactNode }> = [
    { key: "goals", label: "Goals", color: "#1fae55", rules: ["GOAL", "HAT_TRICK"], counts: "GOAL", icon: <BallIcon /> },
    { key: "assists", label: "Assists", color: "#3d8bff", rules: ["ASSIST"], counts: "ASSIST", icon: <BootIcon /> },
    { key: "motm", label: "MOTM", color: "#c89010", rules: ["MOTM"], counts: "MOTM", icon: <TrophyIcon /> },
];

export interface Highlight {
    key: string;
    label: string;
    color: string;
    icon: ReactNode;
    /** How many there were: goals scored, assists made, Man of the Match awards. */
    count: number;
    /** The points they earned (a hat-trick's bonus counts with the goals). */
    points: number;
}

/**
 * The breakdown as the three highlights, and what is left of the season's points besides them:
 * results, clean sheets, saves and any newer rule, less cards and own goals.
 */
export const seasonHighlights = (lines: IPointBreakdownLine[], total: number) => {
    const highlights: Highlight[] = HIGHLIGHTS.map((h) => ({
        key: h.key,
        label: h.label,
        color: h.color,
        icon: h.icon,
        count: lines.find((l) => l.key === h.counts)?.count ?? 0,
        points: lines.filter((l) => h.rules.includes(l.key) && l.points > 0).reduce((t, l) => t + l.points, 0),
    }));
    const highlighted = highlights.reduce((t, h) => t + h.points, 0);
    return { highlights, rest: Math.max(0, total - highlighted) };
};

const R = 44;
const STROKE = 12;
const CIRC = 2 * Math.PI * R;
/** The surface showing between arcs. */
const GAP = 2.5;

/**
 * The season's points as a ring: an arc for each highlight's share, on a track that stands for the
 * rest of the points; the total in its middle.
 */
function Ring({ highlights, rest, total, active, onActive }: { highlights: Highlight[]; rest: number; total: number; active: string | null; onActive: (key: string | null) => void }) {
    const whole = highlights.reduce((t, h) => t + h.points, 0) + rest;
    let offset = 0;
    return (
        <div className="ts__ring">
            <svg viewBox="0 0 110 110" aria-hidden focusable="false">
                <circle cx={55} cy={55} r={R} fill="none" className="ts__track" strokeWidth={STROKE}>
                    <title>{`Results, clean sheets and the rest, less cards: ${rest} pts`}</title>
                </circle>
                {whole > 0 &&
                    highlights
                        .filter((h) => h.points > 0)
                        .map((h) => {
                            const length = (h.points / whole) * CIRC;
                            const dash = Math.max(0.5, length - GAP);
                            const arc = (
                                <circle
                                    key={h.key}
                                    cx={55}
                                    cy={55}
                                    r={R}
                                    fill="none"
                                    stroke={h.color}
                                    strokeWidth={active === h.key ? STROKE + 3 : STROKE}
                                    strokeDasharray={`${dash} ${CIRC - dash}`}
                                    strokeDashoffset={-offset}
                                    transform="rotate(-90 55 55)"
                                    opacity={active && active !== h.key ? 0.35 : 1}
                                    onMouseEnter={() => onActive(h.key)}
                                    onMouseLeave={() => onActive(null)}
                                >
                                    <title>{`${h.label}: ${h.points} pts (${Math.round((h.points / whole) * 100)}% of the points)`}</title>
                                </circle>
                            );
                            offset += length;
                            return arc;
                        })}
            </svg>
            <span className="ts__total">
                <b>{total}</b>
                <small>Total Points</small>
            </span>
        </div>
    );
}

/** The season so far: its points in a ring, and its goals, assists and Men of the Match beside it. */
export default function TeamStats({ season }: { season: string }) {
    const { data, isLoading, isError } = useGetRankingsQuery({ season });
    const [active, setActive] = useState<string | null>(null);
    const total = (data?.rows ?? []).reduce((t, r) => t + r.points, 0);
    const { highlights, rest } = seasonHighlights(data?.breakdown ?? [], total);

    return (
        <section className="rk-panel ts" aria-label={`Team stats, season ${season}`}>
            <div className="rk-phead">
                <BarChartOutlined className="rk-gold" aria-hidden />
                <h2>
                    Team Stats <span className="rk-faint">(Season {season})</span>
                </h2>
            </div>
            {isLoading ? (
                <div className="rk-empty">
                    <Spin size="small" />
                </div>
            ) : isError ? (
                <div className="rk-empty">Couldn't load the season.</div>
            ) : (
                <div className="ts__body">
                    <img className="ts__art" src={goalArt} alt="" aria-hidden draggable={false} />
                    <Ring highlights={highlights} rest={rest} total={total} active={active} onActive={setActive} />
                    <ul className="ts__legend" aria-label="Season in numbers">
                        {highlights.map((h) => (
                            <li
                                key={h.key}
                                className={active === h.key ? "is-on" : undefined}
                                title={`${h.points} pts`}
                                onMouseEnter={() => setActive(h.key)}
                                onMouseLeave={() => setActive(null)}
                                style={{ ["--hl" as string]: h.color }}
                            >
                                <span className="ts__icon" aria-hidden>
                                    {h.icon}
                                </span>
                                <span className="ts__label">{h.label}</span>
                                <b>{h.count}</b>
                                <span className="rk-sr">, {h.points} points</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </section>
    );
}
