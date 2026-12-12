import React from "react";
import dayArt from "../../assets/rankings/award-day.jpg";
import matchArt from "../../assets/rankings/award-motm.jpg";
import weekArt from "../../assets/rankings/award-week.jpg";

/**
 * Sport props for the rankings dashboard: a drawn corner flag, and the pictures behind the award
 * cards. Decoration only: every piece is hidden from assistive technology and ignores the pointer.
 */

/** A corner flag on its pole: gold, with the club's crown on it. */
export function CornerFlag({ className }: { className?: string }) {
    const id = `rk-flag-${React.useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
    return (
        <svg className={className} viewBox="0 0 60 100" aria-hidden focusable="false">
            <defs>
                <linearGradient id={`${id}-pole`} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#8A93A3" />
                    <stop offset="45%" stopColor="#FFFFFF" />
                    <stop offset="100%" stopColor="#6B7484" />
                </linearGradient>
                <linearGradient id={`${id}-cloth`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#FFE07A" />
                    <stop offset="60%" stopColor="#F2B705" />
                    <stop offset="100%" stopColor="#B57F00" />
                </linearGradient>
            </defs>
            <ellipse cx={9} cy={97} rx={8} ry={2.2} fill="rgba(0, 0, 0, 0.45)" />
            <rect x={7} y={6} width={3.6} height={91} rx={1.6} fill={`url(#${id}-pole)`} />
            <circle cx={8.8} cy={6} r={2.6} fill="#E6EAF0" />
            {/* The cloth, caught by the wind. */}
            <path d="M10.6 9C24 5 33 14 52 11C44 20 46 28 52 37C34 39 25 31 10.6 36Z" fill={`url(#${id}-cloth)`} />
            <path d="M10.6 22C26 19 36 27 49 24" fill="none" stroke="rgba(120, 80, 0, 0.35)" strokeWidth={1} />
            <path d="M22 28l2.5-9 5 5 4-7 4 7 5-5 2.5 9z" fill="#1B2130" opacity={0.85} />
        </svg>
    );
}

/** The scene behind an award card's right side. */
export type ArtScene = "strike" | "salute" | "net";

/** Each picture with its size in pixels: the card keeps its shape, so none of it is cropped. */
const SCENES: Record<ArtScene, { src: string; width: number; height: number }> = {
    strike: { src: dayArt, width: 328, height: 218 },
    salute: { src: weekArt, width: 378, height: 218 },
    net: { src: matchArt, width: 416, height: 218 },
};

/**
 * The picture at the right of an award card, fading into the card: a striker in a burst of golden
 * light for the day, a player saluting the crowd under the floodlights for the week, the ball in
 * the back of the net for a match.
 */
export function AwardArt({ scene }: { scene: ArtScene }) {
    const { src, width, height } = SCENES[scene];
    return (
        <span className={`rk-art rk-art--${scene}`} style={{ aspectRatio: `${width} / ${height}` }} aria-hidden>
            <img className="rk-art__photo" src={src} alt="" width={width} height={height} draggable={false} decoding="async" />
        </span>
    );
}
