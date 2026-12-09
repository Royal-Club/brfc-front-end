import React from "react";

/** A point on the cubic Bézier the branch follows. */
const bezier = (t: number, a: number, b: number, c: number, d: number) =>
    (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t ** 2 * c + t ** 3 * d;

// The branch: from the base at the bottom, curving out and up to the tip.
const P = { x: [44, 8, 4, 26], y: [116, 96, 44, 6] };
const STEPS = [0.1, 0.22, 0.34, 0.46, 0.58, 0.7, 0.82];

const leaves = STEPS.flatMap((t, i) => {
    const x = bezier(t, P.x[0], P.x[1], P.x[2], P.x[3]);
    const y = bezier(t, P.y[0], P.y[1], P.y[2], P.y[3]);
    // Direction of the branch here, for the angle the leaves grow at.
    const dx = bezier(t + 0.01, P.x[0], P.x[1], P.x[2], P.x[3]) - x;
    const dy = bezier(t + 0.01, P.y[0], P.y[1], P.y[2], P.y[3]) - y;
    const angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    const size = 1 - i * 0.05;
    return [
        { x, y, angle: angle - 38, size, outer: true },
        { x, y, angle: angle + 38, size, outer: false },
    ];
});

/** Light, body and shade of each podium metal: the wreath and the rings take their shine from these. */
export const METALS = [
    { light: "#FFF2BF", base: "#D4AF37", dark: "#8A6A1E" },
    { light: "#FFFFFF", base: "#C9D1D9", dark: "#7D8794" },
    { light: "#FFD7AE", base: "#CD7F32", dark: "#7C4318" },
];

// The wreath, in a 200 × 200 box round a photo of radius 66: each branch climbs the circle from
// near the bottom to near the top, leaving the top open as a laurel crown does.
const WREATH_R = 80;
const ARC = { from: 112, to: 242 };
const WREATH_LEAVES = 9;
const rad = (deg: number) => (deg * Math.PI) / 180;
const onCircle = (deg: number, r = WREATH_R) => ({ x: 100 + r * Math.cos(rad(deg)), y: 100 + r * Math.sin(rad(deg)) });

const wreathLeaves = Array.from({ length: WREATH_LEAVES }, (_, i) => {
    const deg = ARC.from + ((ARC.to - ARC.from) * (i + 0.5)) / WREATH_LEAVES;
    const p = onCircle(deg);
    // Along the branch (towards its tip) and away from the photo.
    const along = { x: -Math.sin(rad(deg)), y: Math.cos(rad(deg)) };
    const out = { x: Math.cos(rad(deg)), y: Math.sin(rad(deg)) };
    const size = 1 - i * 0.045;
    const ry = 12.5 * size;
    return [1, -1].map((side) => {
        // Each leaf leans 38° off the branch, outwards or inwards, its base on the stem.
        const lean = rad(38);
        const dir = {
            x: along.x * Math.cos(lean) + side * out.x * Math.sin(lean),
            y: along.y * Math.cos(lean) + side * out.y * Math.sin(lean),
        };
        return {
            cx: p.x + dir.x * ry * 0.9,
            cy: p.y + dir.y * ry * 0.9,
            rx: 5 * size,
            ry,
            angle: (Math.atan2(dir.y, dir.x) * 180) / Math.PI - 90,
            inner: side === -1,
        };
    });
}).flat();

const stemStart = onCircle(ARC.from);
const stemEnd = onCircle(ARC.to);
const tip = onCircle(ARC.to + 6);
const tipAngle = ARC.to + 90 + 90;

/** A laurel wreath round a podium photo, in the metal of its place (0 gold, 1 silver, 2 bronze). */
export function Wreath({ metal, className }: { metal: number; className?: string }) {
    const id = `rk-wreath-${React.useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
    const tone = METALS[metal] ?? METALS[0];
    const branch = (
        <>
            <path
                d={`M${stemStart.x} ${stemStart.y} A ${WREATH_R} ${WREATH_R} 0 0 1 ${stemEnd.x} ${stemEnd.y}`}
                fill="none"
                stroke={`url(#${id})`}
                strokeWidth={3}
                strokeLinecap="round"
            />
            {wreathLeaves.map((leaf, i) => (
                <ellipse
                    key={i}
                    cx={leaf.cx}
                    cy={leaf.cy}
                    rx={leaf.rx}
                    ry={leaf.ry}
                    fill={`url(#${id})`}
                    opacity={leaf.inner ? 0.82 : 1}
                    transform={`rotate(${leaf.angle} ${leaf.cx} ${leaf.cy})`}
                />
            ))}
            <ellipse cx={tip.x} cy={tip.y} rx={4.6} ry={10} fill={`url(#${id})`} transform={`rotate(${tipAngle} ${tip.x} ${tip.y})`} />
        </>
    );
    return (
        <svg className={className} viewBox="0 0 200 200" aria-hidden focusable="false">
            <defs>
                <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor={tone.light} />
                    <stop offset="45%" stopColor={tone.base} />
                    <stop offset="100%" stopColor={tone.dark} />
                </linearGradient>
            </defs>
            {branch}
            <g transform="translate(200 0) scale(-1 1)">{branch}</g>
        </svg>
    );
}

interface Props {
    /** The branch on the right is the left one mirrored. */
    side: "left" | "right";
    color?: string;
    height?: number;
    className?: string;
}

/** One branch of a laurel wreath; a pair frames a title or a winner's photo. */
export default function Laurel({ side, color = "#D8BC84", height = 60, className }: Props) {
    return (
        <svg
            className={className}
            viewBox="0 0 52 120"
            height={height}
            width={(height * 52) / 120}
            aria-hidden
            focusable="false"
            style={side === "right" ? { transform: "scaleX(-1)" } : undefined}
        >
            <path
                d={`M${P.x[0]} ${P.y[0]} C ${P.x[1]} ${P.y[1]}, ${P.x[2]} ${P.y[2]}, ${P.x[3]} ${P.y[3]}`}
                fill="none"
                stroke={color}
                strokeWidth={2.2}
                strokeLinecap="round"
            />
            {leaves.map((leaf, i) => (
                <ellipse
                    key={i}
                    cx={leaf.x}
                    cy={leaf.y}
                    rx={3.6 * leaf.size}
                    ry={9 * leaf.size}
                    fill={color}
                    opacity={leaf.outer ? 1 : 0.72}
                    transform={`rotate(${leaf.angle} ${leaf.x} ${leaf.y}) translate(0 ${-8 * leaf.size})`}
                />
            ))}
            <ellipse cx={P.x[3]} cy={P.y[3] - 2} rx={3.2} ry={7} fill={color} />
        </svg>
    );
}
