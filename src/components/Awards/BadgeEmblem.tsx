import React from "react";
import { METALS } from "../Rankings/Laurel";
import { BadgeEmblemKind } from "./badgeDesigns";

/** The navy the medallion is filled with: details cut into the metal show it through. */
const NAVY = "#14213D";

/** A five-pointed star round (cx, cy), point up. */
const star = (cx: number, cy: number, outer: number, inner = outer * 0.42) =>
    Array.from({ length: 10 }, (_, i) => {
        const r = i % 2 === 0 ? outer : inner;
        const a = (Math.PI / 5) * i - Math.PI / 2;
        return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`;
    }).join(" ");

/** Twelve rays round the sun, long and short in turn. */
const rays = Array.from({ length: 12 }, (_, i) => {
    const a = (Math.PI / 6) * i - Math.PI / 2;
    const tip = i % 2 === 0 ? 45 : 38;
    const half = 0.17;
    const p = (r: number, da: number) => `${(50 + r * Math.cos(a + da)).toFixed(2)},${(50 + r * Math.sin(a + da)).toFixed(2)}`;
    return `${p(26, -half)} ${p(tip, 0)} ${p(26, half)}`;
});

/** The calendar's cells, four across and three down; one holds a star instead. */
const CELLS = Array.from({ length: 12 }, (_, i) => ({ x: 25.5 + (i % 4) * 13, y: 45 + Math.floor(i / 4) * 11.5 }));
const STAR_CELL = 6;

function Shape({ kind, fill, edge }: { kind: BadgeEmblemKind; fill: string; edge: string }) {
    const metal = { fill, stroke: edge, strokeWidth: 1.2, strokeLinejoin: "round" as const };
    switch (kind) {
        case "trophy":
            return (
                <>
                    {/* Handles, then the cup over them, the stem, the foot and the plinth. */}
                    <path d="M33 25h-10c0 12 5 18 12 19M67 25h10c0 12-5 18-12 19" fill="none" stroke={fill} strokeWidth={5} strokeLinecap="round" />
                    <path d="M31 18h38v20c0 14-8.5 24-19 24S31 52 31 38z" {...metal} />
                    <rect x={45} y={61} width={10} height={10} {...metal} />
                    <path d="M37 71h26l3 9H34z" {...metal} />
                    <rect x={29} y={80} width={42} height={7} rx={2} {...metal} />
                    <polygon points={star(50, 37, 9)} fill={NAVY} opacity={0.85} />
                </>
            );
        case "sun":
            return (
                <>
                    {rays.map((points, i) => (
                        <polygon key={i} points={points} {...metal} />
                    ))}
                    <circle cx={50} cy={50} r={23} {...metal} />
                    <polygon points={star(50, 50.5, 12.5)} fill={NAVY} opacity={0.85} />
                </>
            );
        case "calendar":
            return (
                <>
                    <rect x={18} y={22} width={64} height={62} rx={8} {...metal} />
                    {/* The header band, darker; its lower corners square. */}
                    <path d="M18 38V30a8 8 0 0 1 8-8h48a8 8 0 0 1 8 8v8z" fill={NAVY} opacity={0.45} />
                    <rect x={32} y={13} width={7} height={17} rx={3.5} {...metal} />
                    <rect x={61} y={13} width={7} height={17} rx={3.5} {...metal} />
                    {CELLS.map((cell, i) =>
                        i === STAR_CELL ? (
                            <polygon key={i} points={star(cell.x + 4.5, cell.y + 3.8, 7)} fill={NAVY} />
                        ) : (
                            <rect key={i} x={cell.x} y={cell.y} width={9} height={7.5} rx={1.5} fill={NAVY} opacity={0.5} />
                        ),
                    )}
                </>
            );
        case "crown":
            return (
                <>
                    <path d="M18 71L13 31l21 17L50 20l16 28 21-17-5 40z" {...metal} />
                    <rect x={17} y={70} width={66} height={12} rx={3} {...metal} />
                    {[34, 50, 66].map((x) => (
                        <circle key={x} cx={x} cy={76} r={2.8} fill={NAVY} opacity={0.8} />
                    ))}
                    {[
                        [13, 31, 5],
                        [50, 20, 5.5],
                        [87, 31, 5],
                    ].map(([cx, cy, r]) => (
                        <circle key={cx} cx={cx} cy={cy} r={r} {...metal} />
                    ))}
                </>
            );
        default:
            return (
                <>
                    <path d="M36 12h10l4 22-9 3zM64 12H54l-4 22 9 3z" fill={NAVY} opacity={0.6} stroke={edge} strokeWidth={1.2} />
                    <circle cx={50} cy={60} r={26} {...metal} />
                    <polygon points={star(50, 60, 13)} fill={NAVY} opacity={0.85} />
                </>
            );
    }
}

/** The badge's emblem in its metal: polished, with light falling from the top left. */
export default function BadgeEmblem({ kind, metal, className }: { kind: BadgeEmblemKind; metal: number; className?: string }) {
    const id = `ab-emblem-${React.useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
    const tone = METALS[metal] ?? METALS[0];
    return (
        <svg className={className} viewBox="0 0 100 100" aria-hidden focusable="false">
            <defs>
                <linearGradient id={id} x1="0.15" y1="0" x2="0.85" y2="1">
                    <stop offset="0%" stopColor={tone.shine} />
                    <stop offset="35%" stopColor={tone.light} />
                    <stop offset="70%" stopColor={tone.base} />
                    <stop offset="100%" stopColor={tone.dark} />
                </linearGradient>
            </defs>
            <Shape kind={kind} fill={`url(#${id})`} edge={tone.dark} />
        </svg>
    );
}
