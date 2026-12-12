import React from "react";

/**
 * The rankings dashboard's own symbols, drawn in the colour of the text around them
 * (currentColor) and sized by the font (1em) unless given a size. Each is decoration beside a
 * word that already says what it is, so each is hidden from assistive technology.
 */

type IconProps = { className?: string; size?: number | string };

const f = (n: number) => n.toFixed(2);
const rad = (deg: number) => (deg * Math.PI) / 180;

/** The point {@code r} from (cx, cy) in the direction {@code deg} (0° is to the right, 90° down). */
export const at = (cx: number, cy: number, r: number, deg: number) => ({ x: cx + r * Math.cos(rad(deg)), y: cy + r * Math.sin(rad(deg)) });

/** A regular pentagon's points, its first corner in the direction {@code turn}. */
export const pentagon = (cx: number, cy: number, r: number, turn: number) =>
    Array.from({ length: 5 }, (_, i) => at(cx, cy, r, turn + i * 72))
        .map((p) => `${f(p.x)},${f(p.y)}`)
        .join(" ");

function Icon({ className, size = "1em", children, stroke }: IconProps & { children: React.ReactNode; stroke?: boolean }) {
    return (
        <svg
            className={className}
            width={size}
            height={size}
            viewBox="0 0 32 32"
            aria-hidden
            focusable="false"
            fill={stroke ? "none" : "currentColor"}
            stroke={stroke ? "currentColor" : "none"}
            strokeWidth={stroke ? 2.3 : undefined}
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            {children}
        </svg>
    );
}

/** Points: four bars climbing. */
export function BarsIcon(props: IconProps) {
    return (
        <Icon {...props}>
            {[
                [4, 18, 9],
                [10.5, 13, 14],
                [17, 8.5, 18.5],
                [23.5, 4, 23],
            ].map(([x, y, h]) => (
                <g key={x}>
                    <rect x={x} y={y} width={4.8} height={h} rx={1.2} />
                    <rect x={x} y={y} width={2} height={h} rx={1} fill="#FFFFFF" opacity={0.28} />
                </g>
            ))}
            <rect x={2.5} y={28.4} width={27} height={1.8} rx={0.9} opacity={0.75} />
        </Icon>
    );
}

/** Matches: a calendar page. */
export function CalendarIcon(props: IconProps) {
    return (
        <Icon {...props} stroke>
            <rect x={4} y={6.5} width={24} height={21.5} rx={3.5} />
            <path d="M4 12.5H28M10.5 3.5V9M21.5 3.5V9" />
            <g fill="currentColor" stroke="none">
                {[8.2, 14, 19.8].flatMap((x) => [16, 21.2].map((y) => <rect key={`${x}-${y}`} x={x} y={y} width={4} height={3.2} rx={0.8} />))}
            </g>
        </Icon>
    );
}

/** Players: three heads and shoulders. */
export function PlayersIcon(props: IconProps) {
    return (
        <Icon {...props} stroke>
            <circle cx={16} cy={10.5} r={4.6} />
            <path d="M8 27c0-5 3.6-8.8 8-8.8s8 3.8 8 8.8" />
            <circle cx={6.8} cy={13.2} r={3.3} />
            <path d="M1.8 25.5c0-3.9 2.2-6.7 5.3-7.1" />
            <circle cx={25.2} cy={13.2} r={3.3} />
            <path d="M30.2 25.5c0-3.9-2.2-6.7-5.3-7.1" />
        </Icon>
    );
}

const BALL_SPOKES = Array.from({ length: 5 }, (_, k) => -90 + k * 72);

/** Goals: a ball, its panels in the colour. */
export function BallIcon(props: IconProps) {
    const clip = `rk-ic-ball-${React.useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
    return (
        <Icon {...props}>
            <defs>
                <clipPath id={clip}>
                    <circle cx={16} cy={16} r={12.4} />
                </clipPath>
            </defs>
            <circle cx={16} cy={16} r={12.6} fill="none" stroke="currentColor" strokeWidth={2.4} />
            <polygon points={pentagon(16, 16, 4.8, -90)} />
            <g clipPath={`url(#${clip})`}>
                {BALL_SPOKES.map((a) => {
                    const from = at(16, 16, 4.8, a);
                    const to = at(16, 16, 10, a);
                    const patch = at(16, 16, 13, a);
                    return (
                        <g key={a}>
                            <line x1={f(from.x)} y1={f(from.y)} x2={f(to.x)} y2={f(to.y)} stroke="currentColor" strokeWidth={1.6} />
                            <polygon points={pentagon(patch.x, patch.y, 4, a + 180)} />
                        </g>
                    );
                })}
            </g>
        </Icon>
    );
}

/** The boot's upper, toe to the left: the vamp, the laces' edge up to the tongue, the collar, the heel tab. */
const BOOT_UPPER =
    "M2.6 20.9C2.2 19.6 3 18.4 4.4 17.8C7.6 16.6 10.4 15.6 12.6 13.9L17.9 9.4C18.6 8.8 19.3 7.9 19.9 7.3C20.6 6.7 21.6 6.9 21.9 7.8C22.4 9.2 23.7 10 25.1 9.6C25.8 9.4 26.1 8.6 26.4 7.9C26.7 7.1 27.7 6.9 28.3 7.5C29.5 8.9 29.9 11.6 29.9 14.6V18.2C29.9 19.3 29.3 20 28.3 20.2L4.3 22.3C3.5 22.3 2.9 21.8 2.6 20.9Z";
/** The sole, under the upper from toe to heel. */
const BOOT_SOLE = "M3.2 22.4L28.9 20.2C29.6 20.1 30.1 20.6 30 21.3C29.9 22 29.4 22.4 28.7 22.5L4.9 24.6C3.9 24.7 3.1 23.9 3.1 23Z";
/** Where each stud sits under the sole: three under the forefoot, two under the heel. */
const BOOT_STUDS: Array<[number, number]> = [
    [6.8, 24.1],
    [10.8, 23.8],
    [14.8, 23.4],
    [22.6, 22.7],
    [26.6, 22.4],
];
/** Shade drawn over the boot's colour: the laces, the stripe and the seam above the sole. */
const BOOT_SHADE = "rgba(10, 16, 30, 0.55)";

/**
 * Assists: a football boot, side on, the toe to the left: laces, a stripe down its side and studs
 * under the sole, lit from above.
 */
export function BootIcon(props: IconProps) {
    const sheen = `rk-ic-boot-${React.useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
    return (
        <Icon {...props}>
            <defs>
                {/* Light on the top of the boot, shade low on its side. */}
                <linearGradient id={sheen} x1="0" y1="7" x2="0" y2="22" gradientUnits="userSpaceOnUse">
                    <stop offset="0" stopColor="#FFFFFF" stopOpacity={0.5} />
                    <stop offset="0.45" stopColor="#FFFFFF" stopOpacity={0} />
                    <stop offset="0.46" stopColor="#0A2A78" stopOpacity={0} />
                    <stop offset="1" stopColor="#0A2A78" stopOpacity={0.4} />
                </linearGradient>
            </defs>
            <path d={BOOT_UPPER} />
            <path d={BOOT_UPPER} fill={`url(#${sheen})`} />
            <path d="M28.8 11C25.4 13.6 20.6 17.2 14.2 21.4L17.2 21.1C22 18.2 26.2 15.8 29.9 13.8V12.2C29.6 11.7 29.2 11.3 28.8 11Z" fill={BOOT_SHADE} />
            <path d={BOOT_SOLE} />
            <path d={BOOT_SOLE} fill="#FFFFFF" opacity={0.32} />
            {BOOT_STUDS.map(([x, y]) => (
                <rect key={x} x={x - 1.1} y={y} width={2.2} height={2.6} rx={0.7} />
            ))}
            <g fill="none" strokeLinecap="round">
                <path d="M13.3 13.4L15.5 14.3M14.7 12.1L16.9 13.1M16.2 10.9L18.4 11.8" stroke={BOOT_SHADE} strokeWidth={1.1} />
                <path d="M4.2 22.3L28.6 20.2" stroke={BOOT_SHADE} strokeWidth={0.9} />
                <path d="M4.6 18.5C6.8 17.6 9 17 10.8 16.2" stroke="#FFFFFF" strokeWidth={1} opacity={0.55} />
            </g>
        </Icon>
    );
}

/** Man of the Match: a trophy with a star on its cup. */
export function TrophyIcon(props: IconProps) {
    return (
        <Icon {...props}>
            <path d="M9 7H5.2V9C5.2 12 6.8 13.8 9.6 14.3M23 7H26.8V9C26.8 12 25.2 13.8 22.4 14.3" fill="none" stroke="currentColor" strokeWidth={2.2} />
            <path d="M9 4.5H23V11.5C23 15.9 19.9 19.2 16 19.2S9 15.9 9 11.5Z" />
            <rect x={14.6} y={18.8} width={2.8} height={4.8} />
            <path d="M10.5 27.6H21.5V25.7C21.5 24.5 20.6 23.6 19.4 23.6H12.6C11.4 23.6 10.5 24.5 10.5 25.7Z" />
            <polygon
                points={Array.from({ length: 10 }, (_, i) => at(16, 11.4, i % 2 ? 1.6 : 3.8, -90 + i * 36))
                    .map((p) => `${f(p.x)},${f(p.y)}`)
                    .join(" ")}
                fill="rgba(10, 16, 30, 0.55)"
            />
            <path d="M10.6 6.2V11.4C10.6 13.4 11.4 15 12.6 16.1" fill="none" stroke="#FFFFFF" strokeWidth={1.2} opacity={0.35} />
        </Icon>
    );
}

/** Clean sheets: a goalkeeper's glove, fingers up, the thumb out to the left and a strap at the wrist. */
export function GloveIcon(props: IconProps) {
    return (
        <Icon {...props}>
            {[
                [9.2, 5.2, 11],
                [13.2, 3, 13],
                [17.2, 3.6, 12.5],
                [21.2, 6.4, 10],
            ].map(([x, y, h]) => (
                <rect key={x} x={x} y={y} width={3.6} height={h} rx={1.8} />
            ))}
            <rect x={9.2} y={12} width={15.6} height={11.5} rx={4} />
            <rect x={3.6} y={12.6} width={4.2} height={10} rx={2.1} transform="rotate(-32 5.7 17.6)" />
            <rect x={10.2} y={23.2} width={13.6} height={5.8} rx={1.6} />
            <rect x={10.2} y={23.2} width={13.6} height={1.4} fill="rgba(10, 16, 30, 0.55)" />
            <path d="M11 7.5V14M15 5.5V13M19 6V13" fill="none" stroke="#FFFFFF" strokeWidth={1} opacity={0.35} strokeLinecap="round" />
        </Icon>
    );
}

/** Discipline: a card held up, another behind it. */
export function CardsIcon(props: IconProps) {
    return (
        <Icon {...props}>
            <rect x={5.5} y={5.5} width={13} height={19} rx={2.2} transform="rotate(-14 12 15)" opacity={0.5} />
            <rect x={13} y={6.5} width={13} height={19} rx={2.2} transform="rotate(9 19.5 16)" />
            <path d="M15.6 9.6L15 15" fill="none" stroke="#FFFFFF" strokeWidth={1.2} opacity={0.4} strokeLinecap="round" />
        </Icon>
    );
}

/** A match: the scoreboard on its posts. */
export function ScoreboardIcon(props: IconProps) {
    return (
        <Icon {...props} stroke>
            <rect x={3.5} y={6} width={25} height={15} rx={2.5} />
            <path d="M16 9.5V17.5M10 27V21M22 27V21" />
            <rect x={7.5} y={10} width={4.5} height={7} rx={1} />
            <rect x={20} y={10} width={4.5} height={7} rx={1} />
        </Icon>
    );
}
