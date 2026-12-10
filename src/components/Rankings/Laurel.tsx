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

/** Highlight, light, body and shade of each podium metal: the wreath takes its shine from these. */
export const METALS = [
    { shine: "#FFF3C4", light: "#F5D56E", base: "#C99A2E", dark: "#6B4A0C" },
    { shine: "#FFFFFF", light: "#EEF1F5", base: "#B5BEC9", dark: "#545E6B" },
    { shine: "#FFE6CC", light: "#F2B47C", base: "#C77A35", dark: "#5E3110" },
];

// The wreath, in a 200 × 200 box round a photo of radius 66: each branch climbs the circle from
// beside the medal at the bottom to near the top, leaving the top open as a laurel crown does.
const WREATH_R = 81;
const ARC = { from: 110, to: 246 };
const NODES = 10;
const rad = (deg: number) => (deg * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const onCircle = (a: number, r = WREATH_R) => ({ x: 100 + r * Math.cos(rad(a)), y: 100 + r * Math.sin(rad(a)) });
/** Towards the branch's tip, and away from the photo, at a point of the circle. */
const along = (a: number) => ({ x: -Math.sin(rad(a)), y: Math.cos(rad(a)) });
const outward = (a: number) => ({ x: Math.cos(rad(a)), y: Math.sin(rad(a)) });
const f = (n: number) => n.toFixed(2);

/** An almond leaf along +x, its base at the origin, `w` about its widest. */
const leafPath = (l: number, w: number) =>
    `M0 0C${f(l * 0.28)} ${f(-w * 1.4)} ${f(l * 0.7)} ${f(-w * 1.2)} ${f(l)} 0C${f(l * 0.7)} ${f(w * 1.2)} ${f(l * 0.28)} ${f(w * 1.4)} 0 0Z`;
/** Its lower half, to darken: the leaf looks folded along its rib. */
const leafShade = (l: number, w: number) => `M0 0C${f(l * 0.28)} ${f(w * 1.4)} ${f(l * 0.7)} ${f(w * 1.2)} ${f(l)} 0Z`;

// Two leaves at each node, one leaning out and one in; the inner one a little further along so
// they alternate. They shrink towards the tip.
const wreathLeaves = Array.from({ length: NODES }, (_, i) => {
    const t = (i + 0.5) / NODES;
    const size = 1 - t * 0.36;
    return [1, -1].map((side) => {
        const a = ARC.from + (ARC.to - ARC.from) * (t + (side === -1 ? 0.4 / NODES : 0));
        const p = onCircle(a);
        const lean = rad(side === 1 ? 42 : 34);
        const u = along(a);
        const o = outward(a);
        const dir = { x: u.x * Math.cos(lean) + side * o.x * Math.sin(lean), y: u.y * Math.cos(lean) + side * o.y * Math.sin(lean) };
        return { x: p.x, y: p.y, angle: deg(Math.atan2(dir.y, dir.x)), l: 28 * size, w: 7.4 * size, inner: side === -1 };
    });
}).flat();

// Berries in the crook of a few nodes, on the outside.
const berries = [1, 4, 7].map((i) => {
    const a = ARC.from + ((ARC.to - ARC.from) * (i + 0.15)) / NODES;
    const p = onCircle(a, WREATH_R + 7);
    return { x: p.x, y: p.y, r: 3 - i * 0.12 };
});

const stemStart = onCircle(ARC.from);
const stemEnd = onCircle(ARC.to);
const tipAngle = deg(Math.atan2(along(ARC.to).y, along(ARC.to).x));

/** A laurel wreath round a podium photo, in the metal of its place (0 gold, 1 silver, 2 bronze). */
export function Wreath({ metal, className }: { metal: number; className?: string }) {
    const id = `rk-wreath-${React.useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
    const tone = METALS[metal] ?? METALS[0];
    const fill = `url(#${id})`;
    const branch = (
        <>
            <path
                d={`M${f(stemStart.x)} ${f(stemStart.y)} A ${WREATH_R} ${WREATH_R} 0 0 1 ${f(stemEnd.x)} ${f(stemEnd.y)}`}
                fill="none"
                stroke={fill}
                strokeWidth={2.6}
                strokeLinecap="round"
            />
            {wreathLeaves.map((leaf, i) => (
                <g key={i} transform={`translate(${f(leaf.x)} ${f(leaf.y)}) rotate(${f(leaf.angle)})`}>
                    <path d={leafPath(leaf.l, leaf.w)} fill={fill} stroke={tone.light} strokeOpacity={0.55} strokeWidth={0.6} />
                    <path d={leafShade(leaf.l, leaf.w)} fill="#000" opacity={leaf.inner ? 0.34 : 0.2} />
                    <path d={`M${f(leaf.l * 0.06)} 0L${f(leaf.l * 0.86)} 0`} stroke={tone.dark} strokeOpacity={0.6} strokeWidth={0.7} />
                </g>
            ))}
            {berries.map((b, i) => (
                <circle key={i} cx={f(b.x)} cy={f(b.y)} r={b.r} fill={`url(#${id}-b)`} />
            ))}
            <g transform={`translate(${f(stemEnd.x)} ${f(stemEnd.y)}) rotate(${f(tipAngle)})`}>
                <path d={leafPath(17, 5.2)} fill={fill} stroke={tone.light} strokeOpacity={0.55} strokeWidth={0.6} />
                <path d={leafShade(17, 5.2)} fill="#000" opacity={0.25} />
            </g>
        </>
    );
    return (
        <svg className={className} viewBox="0 0 200 200" aria-hidden focusable="false">
            <defs>
                {/* Bands of light down the branch, as polished metal catches it. */}
                <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="40" y1="14" x2="110" y2="196">
                    <stop offset="0%" stopColor={tone.light} />
                    <stop offset="20%" stopColor={tone.base} />
                    <stop offset="40%" stopColor={tone.dark} />
                    <stop offset="58%" stopColor={tone.light} />
                    <stop offset="78%" stopColor={tone.base} />
                    <stop offset="100%" stopColor={tone.dark} />
                </linearGradient>
                <radialGradient id={`${id}-b`} cx="35%" cy="32%" r="70%">
                    <stop offset="0%" stopColor={tone.shine} />
                    <stop offset="45%" stopColor={tone.base} />
                    <stop offset="100%" stopColor={tone.dark} />
                </radialGradient>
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
