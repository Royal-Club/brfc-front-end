import React from "react";
import { positionGroup, positionKey } from "../../utils/playerStatsUtils";

/**
 * Where each position stands, as x and y percentages of a pitch seen from above with the team
 * attacking to the right, so the left back is at the top.
 */
const SPOT: Record<string, [number, number]> = {
    GOALKEEPER: [7, 50],
    RIGHT_BACK: [25, 84],
    LEFT_BACK: [25, 16],
    CENTER_BACK_1: [23, 50],
    CENTER_BACK_2: [23, 50],
    DEFENSIVE_MIDFIELD: [40, 50],
    CENTRAL_MIDFIELD: [52, 50],
    ATTACKING_MIDFIELD: [64, 50],
    RIGHT_WING_FORWARD: [79, 82],
    LEFT_WING_FORWARD: [79, 18],
    STRIKER: [88, 50],
};

/** Marker colour for each line, shared with anything that labels a position beside the pitch. */
export const GROUP_COLOR = { GK: "#F5B841", DEF: "#5B9BFF", MID: "#43C46F", FWD: "#FF6B6B" };

// The pitch is drawn 100 long and 64 wide, about a real pitch's proportions.
const LONG = 100;
const WIDE = 64;

interface PositionPitchProps {
    position?: string | null;
}

/** A small pitch with a marker where the player plays. Nothing is marked without a position. */
export default function PositionPitch({ position }: PositionPitchProps) {
    const key = positionKey(position);
    const spot = key ? SPOT[key] : undefined;
    const color = GROUP_COLOR[positionGroup(position)];
    const label = spot ? "Their position on the pitch" : "No position set";

    const W = LONG;
    const H = WIDE;
    const x = spot ? (spot[0] / 100) * W : 0;
    const y = spot ? (spot[1] / 100) * H : 0;

    return (
        <svg className="pf-pitch" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
            {/* Mown stripes */}
            {Array.from({ length: 10 }).map((_, i) => (
                <rect key={i} x={i * 10} y={0} width={10} height={H} fill={i % 2 ? "#1B4A35" : "#1E5139"} />
            ))}
            <g fill="none" stroke="rgba(255,255,255,0.32)" strokeWidth={0.5}>
                <rect x={1} y={1} width={W - 2} height={H - 2} />
                <line x1={W / 2} y1={1} x2={W / 2} y2={H - 1} />
                <circle cx={W / 2} cy={H / 2} r={8} />
                <rect x={1} y={H / 2 - 17} width={15} height={34} />
                <rect x={1} y={H / 2 - 8} width={5} height={16} />
                <rect x={W - 16} y={H / 2 - 17} width={15} height={34} />
                <rect x={W - 6} y={H / 2 - 8} width={5} height={16} />
            </g>
            <circle cx={W / 2} cy={H / 2} r={0.8} fill="rgba(255,255,255,0.4)" />
            {spot && (
                <g>
                    <circle cx={x} cy={y} r={7} fill={color} opacity={0.18} />
                    <circle cx={x} cy={y} r={4.2} fill={color} opacity={0.35} />
                    <circle cx={x} cy={y} r={2.6} fill={color} stroke="#0E1830" strokeWidth={0.6} />
                </g>
            )}
        </svg>
    );
}
