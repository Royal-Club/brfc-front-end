import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { serverTime } from "../../utils/matchTime";

// ─── The matchday shot ──────────────────────────────────────────────────────
// An original drawing (goal, net, ball, six-yard box) behind the matchday header. Decorative only.
// On a loop the squad take their kicks: each confirmed player, in the order they said yes, runs up,
// plants beside the ball and strikes it into the net, a different part of the goal each time, then
// celebrates while their place in the squad and their shirt name come up in the net ("3 IN").
//
// The kicker is a jointed figure (hips, knees, ankles, shoulders, elbows) posed frame by frame from a
// running stride and a set of key poses, so the run and the strike move like a footballer's. One clock
// drives the kicker, the ball, the net and the score, so they always agree; it pauses while the art is
// off screen. With reduced motion nothing moves: the ball is already in the net and the whole squad's
// count shows. Styles: the mdc-shot rules in theme/matchdayCard.css.
//
// Lengths are SVG user units: the viewBox is 520 x 160.

// ─── Scene ──────────────────────────────────────────────────────────────────

/** Grass under the kicker and the ball's spot; nearer the viewer than the goal line (y 132). */
const GROUND = 155;
/** The ball at rest on its spot. */
const SPOT = { x: 398, y: 145, r: 10 };
/** The ball is drawn about this point at this size, then moved and scaled into place. */
const BALL = { x: 432, y: 110, r: 36 };
/** Floor of the net at the back of the goal, and the ball's size once it is back there. */
const NET_FLOOR = 124;
const NET_R = 7.8;
/** Where the back of the goal is, for the score to sit inside. */
const BACK = { left: 94, right: 286 };
/** How fast a ball drops in the net, units/s², and how much of its speed a bounce keeps. */
const GRAVITY = 1400;
const BOUNCE = 0.35;

interface Shot {
    /** Where the ball meets the net. */
    x: number;
    y: number;
    /** How far the flight rises above the higher end of it: a lofted strike or a drive. */
    lift: number;
    /** Where it ends up on the floor of the net. */
    restX: number;
}

/**
 * Every goal goes somewhere else, in this order. Each flight stays under the crossbar (y 48) once it
 * is across the right post (x 310), and every resting place leaves room for the score beside it.
 */
const SHOTS: Shot[] = [
    { x: 110, y: 70, lift: 22, restX: 112 }, // top left
    { x: 268, y: 113, lift: 6, restX: 264 }, // bottom right
    { x: 270, y: 70, lift: 18, restX: 266 }, // top right
    { x: 112, y: 113, lift: 6, restX: 114 }, // bottom left
    { x: 186, y: 66, lift: 22, restX: 152 }, // high, through the middle; rolls left
    { x: 122, y: 92, lift: 12, restX: 120 }, // left, half height
    { x: 256, y: 90, lift: 12, restX: 252 }, // right, half height
];

// ─── Timing, seconds into a turn ────────────────────────────────────────────

/** One player's turn, from the run-up to the ball back on its spot. */
const TURN = 6.4;
/** The run-up hands over to the plant and strike. */
const RUN_END = 0.9;
/** Boot meets ball. */
const STRIKE = 1.24;
/** Turns round after celebrating, and jogs off. */
const TURN_ROUND = 3.0;
const JOG = 3.15;
const GONE = 4.15;
/** The ball and score fade from the net, and the ball is put back on its spot. */
const CLEAR = 4.5;
const RESPOT = 5.0;

/** Seconds a shot takes to reach the net: longer flights take a little longer. */
const flightTime = (s: Shot) => 0.42 + Math.hypot(s.x - SPOT.x, s.y - SPOT.y) / 900;

// ─── The kicker ─────────────────────────────────────────────────────────────

/** Limb lengths. Standing, the hips are 64.5 above the grass and the head tops out near y 30. */
const THIGH = 30;
const SHIN = 28;
const UPPER_ARM = 18;
const TORSO = 35;

const SKIN = { near: "#B97A56", far: "#96603F", line: "#6E4129" };
const HAIR = "#1D1410";
const KIT = {
    shorts: "#14213D",
    shortsFar: "#0D172C",
    socks: "#EEF2F7",
    socksFar: "#C3CAD5",
    band: "#C6A15B",
    boots: "#0A0E16",
    sleeve: "#D9B567",
    sleeveFar: "#AC8541",
    trim: "#0E1830",
};

/**
 * Joint angles in degrees. Hips and shoulders swing positive forward (towards the goal, on the left);
 * knees and elbows bend positive; ankles point the toe positive. "Near" is the side facing the viewer,
 * the left: the planting leg. "Far" is the right: the kicking leg.
 */
interface Pose {
    nh: number;
    nk: number;
    na: number;
    fh: number;
    fk: number;
    fa: number;
    ns: number;
    ne: number;
    fs: number;
    fe: number;
    /** Torso tilt: negative leans forward. */
    lean: number;
    /** Height off the grass, for jumps and the run's moment in the air. */
    lift: number;
}

const POSE_KEYS: (keyof Pose)[] = ["nh", "nk", "na", "fh", "fk", "fa", "ns", "ne", "fs", "fe", "lean", "lift"];

const mixPose = (a: Pose, b: Pose, u: number): Pose => {
    const out = { ...a };
    POSE_KEYS.forEach((k) => {
        out[k] = a[k] + (b[k] - a[k]) * u;
    });
    return out;
};

/**
 * A running stride at `phase` (one cycle is two steps). The thigh drives through, the knee folds high
 * behind as the leg swings forward and opens out before the foot lands; each arm, bent at the elbow,
 * pumps against its leg; the body leans into the run. `drive` 1 is a full run, less a jog.
 */
const stride = (phase: number, drive: number): Pose => {
    const leg = (w: number) => ({
        hip: 8 + 36 * drive * Math.sin(w),
        knee: 22 + 88 * drive * Math.pow((1 + Math.cos(w + 0.25)) / 2, 2.2),
        ankle: 8 + 22 * Math.max(0, Math.sin(w - 0.9)),
    });
    const w = 2 * Math.PI * phase;
    const near = leg(w);
    const far = leg(w + Math.PI);
    return {
        nh: near.hip,
        nk: near.knee,
        na: near.ankle,
        fh: far.hip,
        fk: far.knee,
        fa: far.ankle,
        ns: -40 * drive * Math.sin(w),
        ne: 85 - 20 * Math.sin(w),
        fs: 40 * drive * Math.sin(w),
        fe: 85 + 20 * Math.sin(w),
        lean: -14 * drive,
        lift: 3 * drive * Math.pow(Math.sin(2 * w + 0.6), 2),
    };
};

const STAND: Pose = { nh: 6, nk: 12, na: 0, fh: -4, fk: 10, fa: 0, ns: 8, ne: 25, fs: -8, fe: 25, lean: 0, lift: 0 };

/** Run-up stride: arrives at RUN_END with the near (planting) leg reaching for the grass. */
const runPhase = (t: number) => t / 0.44 + 0.205;
const jogPhase = (t: number) => (t - JOG) / 0.5;

/** From the last stride of the run-up to the turn: plant, strike, follow through, land, celebrate. */
const KEYS: { t: number; pose: Pose }[] = [
    { t: RUN_END, pose: stride(runPhase(RUN_END), 1) },
    // Long last stride: planting foot lands beside the ball, kicking leg drawn back with the knee folded.
    // The arms work against the legs: the left thrown up and out for balance, the right swung back.
    { t: 1.12, pose: { nh: 20, nk: 16, na: 0, fh: -42, fk: 105, fa: 35, ns: 62, ne: 48, fs: -55, fe: 35, lean: -2, lift: 0 } },
    // Through the ball: the thigh drives, the knee snaps straight, toe locked down; over the ball.
    // The right arm comes through with the hip as the left starts to drop.
    { t: STRIKE, pose: { nh: 14, nk: 14, na: 0, fh: 25, fk: 15, fa: 40, ns: 42, ne: 55, fs: -12, fe: 60, lean: -10, lift: 0 } },
    { t: 1.3, pose: { nh: 8, nk: 16, na: 5, fh: 48, fk: 8, fa: 40, ns: 30, ne: 60, fs: 8, fe: 70, lean: -6, lift: 0 } },
    // Follow-through: leg up high, body back to balance it, up on the toes, right arm across the front
    { t: 1.48, pose: { nh: 2, nk: 10, na: 22, fh: 80, fk: 16, fa: 30, ns: 8, ne: 62, fs: 42, fe: 80, lean: 8, lift: 2 } },
    // Lands on the kicking foot and steps through
    { t: 1.68, pose: { nh: -25, nk: 45, na: 20, fh: 20, fk: 22, fa: 0, ns: -12, ne: 50, fs: 22, fe: 60, lean: -4, lift: 0 } },
    { t: 1.9, pose: STAND },
    { t: 2.05, pose: STAND },
    // Celebration: crouch, spring up with a fist punched at the sky, land, and pump it
    { t: 2.22, pose: { nh: 30, nk: 58, na: 10, fh: 24, fk: 52, fa: 10, ns: -20, ne: 80, fs: -25, fe: 80, lean: -10, lift: 0 } },
    { t: 2.42, pose: { nh: 70, nk: 110, na: 25, fh: 8, fk: 95, fa: 30, ns: 175, ne: 5, fs: -30, fe: 95, lean: -4, lift: 20 } },
    { t: 2.62, pose: { nh: 25, nk: 40, na: 15, fh: 15, fk: 35, fa: 15, ns: 165, ne: 15, fs: -20, fe: 80, lean: -4, lift: 0 } },
    { t: 2.75, pose: { nh: 26, nk: 50, na: 5, fh: 20, fk: 48, fa: 5, ns: 150, ne: 60, fs: -10, fe: 70, lean: -8, lift: 0 } },
    { t: 2.92, pose: { nh: 8, nk: 15, na: 0, fh: -2, fk: 12, fa: 0, ns: 60, ne: 125, fs: 0, fe: 40, lean: -6, lift: 0 } },
    { t: JOG, pose: STAND },
];

/** Where the kicker's hips are along the grass, over the same stretch. */
const X_KEYS: { t: number; x: number }[] = [
    { t: 0, x: 560 },
    { t: RUN_END, x: 452 },
    { t: 1.12, x: 430 },
    { t: STRIKE, x: 423 },
    { t: 1.48, x: 414 },
    { t: 1.68, x: 398 },
    { t: 1.9, x: 396 },
    { t: 2.22, x: 396 },
    { t: 2.62, x: 390 },
    { t: JOG, x: 390 },
    { t: GONE, x: 560 },
];

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => v * v * (3 - 2 * v);
/** How far `t` is through [a, b], 0 to 1. */
const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const rad = (deg: number) => (deg * Math.PI) / 180;

const poseAt = (t: number): Pose => {
    if (t < RUN_END) return stride(runPhase(t), 1);
    if (t >= JOG) {
        // Eases from standing into the jog rather than snapping into stride.
        return mixPose(STAND, stride(jogPhase(t), 0.75), smooth(span(t, JOG, JOG + 0.18)));
    }
    const i = KEYS.findIndex((_, n) => n === KEYS.length - 1 || KEYS[n + 1].t > t);
    const a = KEYS[i];
    const b = KEYS[Math.min(i + 1, KEYS.length - 1)];
    return b === a ? a.pose : mixPose(a.pose, b.pose, smooth(span(t, a.t, b.t)));
};

const kickerX = (t: number) => {
    const i = X_KEYS.findIndex((_, n) => n === X_KEYS.length - 1 || X_KEYS[n + 1].t > t);
    const a = X_KEYS[i];
    const b = X_KEYS[Math.min(i + 1, X_KEYS.length - 1)];
    if (b === a) return a.x;
    const u = span(t, a.t, b.t);
    // The run-up eases off into the plant; the jog off picks up speed.
    return lerp(a.x, b.x, a.t === 0 ? 1 - Math.pow(1 - u, 1.3) : a.t === JOG ? u * u : smooth(u));
};

/** How far below the hips a leg reaches in this pose: the lower of its toe and heel. */
const legReach = (hip: number, knee: number, ankle: number) => {
    const turn = rad(hip - knee - ankle);
    const ankleY = THIGH * Math.cos(rad(hip)) + SHIN * Math.cos(rad(hip - knee));
    // The sole runs from the toe (-12, 6.5) to the heel (3, 6.5) in the boot's own frame.
    const soleY = (x: number, y: number) => x * Math.sin(turn) + y * Math.cos(turn);
    return ankleY + Math.max(soleY(-12, 6.5), soleY(3, 6.5));
};

// ─── The ball ───────────────────────────────────────────────────────────────

interface BallState {
    x: number;
    y: number;
    r: number;
    spin: number;
    opacity: number;
    /** The grass or net floor under it, for its shadow. */
    floor: number;
}

/** Up and down off the floor of the net: a drop of `height`, then bounces losing speed each time. */
const settle = (time: number, height: number) => {
    let h = Math.max(0, height);
    let fall = Math.sqrt((2 * h) / GRAVITY);
    if (time < fall) return h - 0.5 * GRAVITY * time * time;
    let t = time - fall;
    for (let i = 0; i < 3; i++) {
        h *= BOUNCE * BOUNCE;
        const hop = 2 * Math.sqrt((2 * h) / GRAVITY);
        if (t < hop) return GRAVITY * (hop / 2) * t - 0.5 * GRAVITY * t * t;
        t -= hop;
    }
    return 0;
};

const ballAt = (t: number, s: Shot): BallState => {
    const atSpot: BallState = { x: SPOT.x, y: SPOT.y, r: SPOT.r, spin: 0, opacity: 1, floor: GROUND };
    const flight = flightTime(s);
    const hit = STRIKE + flight;
    if (t < STRIKE) return atSpot;

    if (t < hit) {
        // A curve from the spot to the net, rising by `lift`, slowing a little as it goes.
        const tau = (t - STRIKE) / flight;
        const u = tau * (1.3 - 0.3 * tau);
        const cx = (SPOT.x + s.x) / 2;
        const cy = Math.min(SPOT.y, s.y) - s.lift;
        const x = (1 - u) * (1 - u) * SPOT.x + 2 * u * (1 - u) * cx + u * u * s.x;
        const y = (1 - u) * (1 - u) * SPOT.y + 2 * u * (1 - u) * cy + u * u * s.y;
        return { x, y, r: lerp(SPOT.r, NET_R + 0.4, u), spin: -1100 * (t - STRIKE), opacity: 1, floor: lerp(GROUND, NET_FLOOR + 1, u) };
    }

    // In the net: it pushes in, drops to the floor and settles where it ends up.
    const inNet = t - hit;
    const floorY = NET_FLOOR - NET_R;
    const pushed = { x: s.x - 3 * clamp01(inNet / 0.06), y: s.y + 1 };
    const dropFrom = floorY - pushed.y;
    const roll = smooth(clamp01(inNet / 0.9));
    const fade = t < CLEAR ? 1 : 1 - span(t, CLEAR, CLEAR + 0.4);
    if (t < RESPOT) {
        return {
            x: lerp(pushed.x, s.restX, roll),
            y: floorY - settle(inNet, dropFrom),
            r: NET_R,
            spin: -1100 * flight - 500 * Math.min(inNet, 0.6),
            opacity: fade,
            floor: NET_FLOOR + 1,
        };
    }

    // Back on its spot: dropped in from just above it, out of sight until then.
    const back = t - RESPOT;
    return { ...atSpot, y: SPOT.y - settle(back, 16), opacity: span(t, RESPOT, RESPOT + 0.2) };
};

// ─── Names ──────────────────────────────────────────────────────────────────

export interface Kicker {
    id: number;
    name: string;
}

/** What kickersFrom needs of each squad reply. */
interface SquadReply {
    playerId: number;
    playerName: string;
    participationStatus: boolean | null;
    answeredAt?: string | null;
}

/** The players who said yes, in the order they said it: the order they take their kicks. */
export const kickersFrom = (players: SquadReply[]): Kicker[] =>
    players
        .filter((p) => p.participationStatus === true)
        .map((p) => ({ p, at: serverTime(p.answeredAt) }))
        // A yes with no time recorded goes after the timed ones; names settle ties.
        .sort(
            (a, b) =>
                (Number.isFinite(a.at) ? a.at : Infinity) - (Number.isFinite(b.at) ? b.at : Infinity) ||
                a.p.playerName.localeCompare(b.p.playerName),
        )
        .map(({ p }) => ({ id: p.playerId, name: p.playerName }));

/**
 * The name on the shirt: a nickname in brackets if the player has one, otherwise the last word of the
 * name, as kits carry a surname. Abbreviated prefixes ("Md.", "Md") never count as that word.
 */
export const shirtNameOf = (name: string): string => {
    const nick = /\(([^)]+)\)/.exec(name)?.[1]?.trim();
    if (nick) return nick.toUpperCase();
    const parts = name.replace(/\([^)]*\)/g, " ").trim().split(/\s+/).filter(Boolean);
    const core = parts.filter((p) => !p.endsWith(".") && !/^(md|mohd)$/i.test(p));
    const words = core.length ? core : parts;
    return (words[words.length - 1] || "").toUpperCase();
};

/** Squeezes a line of capitals into `max` units when it would run wider, rather than cutting it off. */
const fitTo = (text: string, fontSize: number, max: number): React.SVGProps<SVGTextElement> =>
    text.length * fontSize * 0.7 > max ? { textLength: max, lengthAdjust: "spacingAndGlyphs" } : {};

// ─── Drawing ────────────────────────────────────────────────────────────────

const polygon = (cx: number, cy: number, r: number, rotationDeg: number) =>
    Array.from({ length: 5 }, (_, i) => {
        const a = ((rotationDeg + i * 72) * Math.PI) / 180;
        return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
    }).join(" ");

const at = (distance: number, deg: number) => {
    const a = (deg * Math.PI) / 180;
    return { x: BALL.x + distance * Math.cos(a), y: BALL.y + distance * Math.sin(a) };
};

// The five panels around the centre one sit in the direction of its corners.
const RING = [-90, -18, 54, 126, 198];
const PANEL_R = 9.5;
const RING_DIST = 27;

/** The ball, drawn about BALL. Only the panels spin, so the shading and highlight keep facing the lights. */
const BallArt = React.forwardRef<SVGGElement>((_, spinRef) => (
    <>
        <circle cx={BALL.x} cy={BALL.y} r={BALL.r} fill="url(#mdc-ball-shade)" />
        <g clipPath="url(#mdc-ball-clip)">
            <g ref={spinRef}>
                <polygon points={polygon(BALL.x, BALL.y, PANEL_R, -90)} fill="#141A24" />
                {RING.map((deg, i) => {
                    const c = at(RING_DIST, deg);
                    const next = RING[(i + 1) % RING.length];
                    const nc = at(RING_DIST, next);
                    // Corner of this panel facing the next one, and the next panel's corner facing back.
                    const a1 = ((deg + 108) * Math.PI) / 180;
                    const a2 = ((next - 108) * Math.PI) / 180;
                    const outA = ((deg - 36) * Math.PI) / 180;
                    const outB = ((deg + 36) * Math.PI) / 180;
                    return (
                        <g key={deg}>
                            <polygon points={polygon(c.x, c.y, PANEL_R, deg + 180)} fill="#141A24" />
                            <g stroke="#3A4250" strokeWidth="1.1">
                                {/* seam from the centre panel's corner out to this panel */}
                                <line
                                    x1={at(PANEL_R, deg).x}
                                    y1={at(PANEL_R, deg).y}
                                    x2={at(RING_DIST - PANEL_R, deg).x}
                                    y2={at(RING_DIST - PANEL_R, deg).y}
                                />
                                {/* seam between neighbouring panels */}
                                <line
                                    x1={c.x + PANEL_R * Math.cos(a1)}
                                    y1={c.y + PANEL_R * Math.sin(a1)}
                                    x2={nc.x + PANEL_R * Math.cos(a2)}
                                    y2={nc.y + PANEL_R * Math.sin(a2)}
                                />
                                {/* seams running off towards the rim */}
                                <line
                                    x1={c.x + PANEL_R * Math.cos(outA)}
                                    y1={c.y + PANEL_R * Math.sin(outA)}
                                    x2={c.x + 30 * Math.cos(outA)}
                                    y2={c.y + 30 * Math.sin(outA)}
                                />
                                <line
                                    x1={c.x + PANEL_R * Math.cos(outB)}
                                    y1={c.y + PANEL_R * Math.sin(outB)}
                                    x2={c.x + 30 * Math.cos(outB)}
                                    y2={c.y + 30 * Math.sin(outB)}
                                />
                            </g>
                        </g>
                    );
                })}
            </g>
            {/* Floodlight highlight */}
            <ellipse cx={BALL.x - 12} cy={BALL.y - 15} rx="11" ry="7" fill="rgba(255,255,255,0.55)" filter="url(#mdc-blur)" />
        </g>
    </>
));
BallArt.displayName = "BallArt";

/** Refs to every part the clock moves. */
interface Rig {
    roots: SVGGElement[];
    pelvises: SVGGElement[];
    leans: SVGGElement[];
    nHip?: SVGGElement;
    nKnee?: SVGGElement;
    nAnkle?: SVGGElement;
    fHip?: SVGGElement;
    fKnee?: SVGGElement;
    fAnkle?: SVGGElement;
    nShoulder?: SVGGElement;
    nElbow?: SVGGElement;
    fShoulder?: SVGGElement;
    fElbow?: SVGGElement;
    mouthShut?: SVGElement;
    mouthOpen?: SVGElement;
    shadow?: SVGEllipseElement;
    tag?: SVGGElement;
}

type Collect = (key: keyof Rig) => (el: SVGElement | null) => void;

/** A leg from the hip down: shorts over the thigh, bare knee, sock and boot, toe towards the goal. */
const Leg: React.FC<{ side: "n" | "f"; collect: Collect }> = ({ side, collect }) => {
    const far = side === "f";
    return (
        <g ref={collect(far ? "fHip" : "nHip")}>
            <path d={`M0 0 L0 ${THIGH}`} stroke={far ? SKIN.far : SKIN.near} strokeWidth="7.5" strokeLinecap="round" />
            <path d="M0 -2 L0 13" stroke={far ? KIT.shortsFar : KIT.shorts} strokeWidth="10.5" strokeLinecap="round" />
            <g ref={collect(far ? "fKnee" : "nKnee")} transform={`translate(0 ${THIGH})`}>
                <path d={`M0 4 L0 ${SHIN}`} stroke={far ? KIT.socksFar : KIT.socks} strokeWidth="7" strokeLinecap="round" />
                <path d="M0 6 L0 9.5" stroke={KIT.band} strokeWidth="7.2" />
                <g ref={collect(far ? "fAnkle" : "nAnkle")} transform={`translate(0 ${SHIN})`}>
                    <path d="M3 -3 L3 5 Q3 6.5 1.5 6.5 L-9 6.5 Q-12 6.5 -12 4 Q-12 2 -9 1.5 L-3 0 Q-1 -3 3 -3 Z" fill={KIT.boots} />
                    <path d="M-11 5.6 L2 5.6" stroke={KIT.band} strokeWidth="1" />
                </g>
            </g>
        </g>
    );
};

/** An arm from the shoulder: sleeve, forearm, fist. */
const Arm: React.FC<{ side: "n" | "f"; collect: Collect }> = ({ side, collect }) => {
    const far = side === "f";
    const skin = far ? SKIN.far : SKIN.near;
    return (
        <g transform={`translate(0 ${-TORSO + 2})`}>
            <g ref={collect(far ? "fShoulder" : "nShoulder")}>
                <path d={`M0 0 L0 ${UPPER_ARM}`} stroke={skin} strokeWidth="5.5" strokeLinecap="round" />
                <path d="M0 -1 L0 8" stroke={far ? KIT.sleeveFar : KIT.sleeve} strokeWidth="7.5" strokeLinecap="round" />
                <g ref={collect(far ? "fElbow" : "nElbow")} transform={`translate(0 ${UPPER_ARM})`}>
                    <path d="M0 0 L0 15" stroke={skin} strokeWidth="5" strokeLinecap="round" />
                    <circle cy="16.5" r="3.2" fill={skin} />
                </g>
            </g>
        </g>
    );
};

/** Hair, from a few cuts, picked by player so the squad do not all look alike. */
const HAIRCUTS = [
    // short crop
    "M-9 -3 Q-10 -11 -2 -11.5 Q8 -12 10 -3 Q10.5 3 8 6 Q7 1 4 -1 Q-2 -5 -9 -3 Z",
    // spiky top
    "M-9 -3 L-8.5 -10 L-5.5 -8.5 L-3.5 -13.5 L-0.5 -9.5 L2.5 -14 L4.5 -9.5 L8 -11.5 L10 -3 Q10.5 3 8 6 Q7 1 4 -1 Q-2 -5 -9 -3 Z",
    // swept fringe
    "M-11 -2 Q-12 -9 -4 -12 Q6 -14 10 -5 Q11 2 8 6 Q7 1 4 -1 Q-1 -6 -6 -5 Q-9 -4 -11 -2 Z",
    // curls
    "M-9 -3 Q-11 -8 -7 -10 Q-6 -14 -1 -13 Q3 -15 6 -12 Q10 -12 10 -7 Q13 -3 10 2 Q10 6 7 6 Q7 1 4 -1 Q-2 -5 -9 -3 Z",
];

/** A face in profile, looking at the goal; the head is drawn about its centre. */
const Head: React.FC<{ id: number; collect: Collect }> = ({ id, collect }) => {
    const beard = Math.floor(id / HAIRCUTS.length) % 3 === 0;
    return (
        <g transform={`translate(-1 ${-TORSO - 13})`}>
            <path d="M-2.5 9 L-2.5 14 L2.5 14 L2.5 9 Z" fill={SKIN.near} />
            <circle r="10" fill={SKIN.near} />
            <path d={HAIRCUTS[Math.abs(id) % HAIRCUTS.length]} fill={HAIR} />
            {beard && <path d="M-9 3 Q-8 9.5 -1 9.8 Q5 9.5 7 5 Q4 7.4 -1 7.4 Q-6 7.4 -9 3 Z" fill={HAIR} />}
            <circle cx="3" cy="0.5" r="2.2" fill={SKIN.far} />
            <path d="M-8.2 -4.4 L-3.6 -4.9" stroke={HAIR} strokeWidth="1.2" strokeLinecap="round" />
            <circle cx="-5.6" cy="-1.6" r="1.2" fill="#14100E" />
            <path d="M-9.6 -1 Q-12.2 2.4 -9.4 3.2" fill={SKIN.near} stroke={SKIN.line} strokeWidth="0.8" />
            <path ref={collect("mouthShut")} d="M-8.4 5.6 Q-6.6 6.5 -4.8 5.4" stroke="#4A2617" strokeWidth="1" fill="none" strokeLinecap="round" />
            <ellipse ref={collect("mouthOpen")} cx="-7" cy="5.9" rx="1.9" ry="2.2" fill="#3A1A10" opacity="0" />
        </g>
    );
};

/** Draws one frame: every joint of the kicker, then the ball, the net, the flash and the score. */
const drawFrame = (
    t: number,
    shot: Shot,
    rig: Rig,
    scene: {
        ball?: SVGGElement | null;
        spin?: SVGGElement | null;
        ballShadow?: SVGEllipseElement | null;
        net?: SVGGElement | null;
        burst?: SVGCircleElement | null;
        score?: SVGGElement | null;
    },
    scoreAt: { x: number; y: number },
) => {
    const set = (el: Element | null | undefined, attr: string, value: string | number) => {
        if (el) el.setAttribute(attr, typeof value === "number" ? value.toFixed(2) : value);
    };

    // The kicker
    const pose = poseAt(t);
    const reach = Math.max(legReach(pose.nh, pose.nk, pose.na), legReach(pose.fh, pose.fk, pose.fa));
    const hipsY = GROUND - reach - pose.lift;
    const x = kickerX(t);
    const facing = t < TURN_ROUND ? 1 : Math.cos(Math.PI * span(t, TURN_ROUND, JOG));
    const shown = t < GONE ? Math.min(span(t, 0, 0.12), 1 - span(t, GONE - 0.45, GONE)) : 0;
    rig.roots.forEach((g) => {
        set(g, "transform", `translate(${x.toFixed(2)} 0) scale(${facing.toFixed(3)} 1)`);
        set(g, "opacity", shown);
    });
    rig.pelvises.forEach((g) => set(g, "transform", `translate(0 ${hipsY.toFixed(2)})`));
    rig.leans.forEach((g) => set(g, "transform", `rotate(${pose.lean.toFixed(2)})`));
    set(rig.nHip, "transform", `rotate(${pose.nh.toFixed(2)})`);
    set(rig.nKnee, "transform", `translate(0 ${THIGH}) rotate(${(-pose.nk).toFixed(2)})`);
    set(rig.nAnkle, "transform", `translate(0 ${SHIN}) rotate(${(-pose.na).toFixed(2)})`);
    set(rig.fHip, "transform", `rotate(${pose.fh.toFixed(2)})`);
    set(rig.fKnee, "transform", `translate(0 ${THIGH}) rotate(${(-pose.fk).toFixed(2)})`);
    set(rig.fAnkle, "transform", `translate(0 ${SHIN}) rotate(${(-pose.fa).toFixed(2)})`);
    set(rig.nShoulder, "transform", `rotate(${pose.ns.toFixed(2)})`);
    set(rig.nElbow, "transform", `translate(0 ${UPPER_ARM}) rotate(${pose.ne.toFixed(2)})`);
    set(rig.fShoulder, "transform", `rotate(${pose.fs.toFixed(2)})`);
    set(rig.fElbow, "transform", `translate(0 ${UPPER_ARM}) rotate(${pose.fe.toFixed(2)})`);
    const shouting = t > 2.2 && t < 3.05;
    set(rig.mouthShut, "opacity", shouting ? 0 : 1);
    set(rig.mouthOpen, "opacity", shouting ? 1 : 0);
    set(rig.shadow, "cx", x);
    set(rig.shadow, "rx", 15 * (1 - pose.lift / 45));
    set(rig.shadow, "opacity", shown * (1 - pose.lift / 35));
    // The name tag rides over the runner until the ball is on its way.
    set(rig.tag, "transform", `translate(${x.toFixed(2)} 0)`);
    set(rig.tag, "opacity", Math.min(span(t, 0.05, 0.3), 1 - span(t, 1.6, 1.9)));

    // The ball and its shadow
    const ball = ballAt(t, shot);
    const k = ball.r / BALL.r;
    set(scene.ball, "transform", `translate(${ball.x.toFixed(2)} ${ball.y.toFixed(2)}) scale(${k.toFixed(4)}) translate(${-BALL.x} ${-BALL.y})`);
    set(scene.ball, "opacity", ball.opacity);
    set(scene.spin, "transform", `rotate(${ball.spin.toFixed(1)} ${BALL.x} ${BALL.y})`);
    const height = ball.floor - (ball.y + ball.r);
    set(scene.ballShadow, "cx", ball.x);
    set(scene.ballShadow, "cy", ball.floor);
    set(scene.ballShadow, "rx", ball.r * 0.95);
    set(scene.ballShadow, "ry", ball.r * 0.22);
    set(scene.ballShadow, "opacity", ball.opacity * 0.6 * Math.max(0.12, 1 - height / 50));

    // The net gives where the ball hits it, springs back past rest and settles; a flash goes off there.
    const hit = STRIKE + flightTime(shot);
    const since = t - hit;
    const give = since > 0 && since < 0.6 ? 1 - 0.075 * Math.exp(-6 * since) * Math.sin(2 * Math.PI * 2.5 * since) : 1;
    set(scene.net, "transform", `translate(${shot.x} ${shot.y}) scale(${give.toFixed(4)}) translate(${-shot.x} ${-shot.y})`);
    const flash = span(t, hit - 0.03, hit + 0.45);
    set(scene.burst, "cx", shot.x - 4);
    set(scene.burst, "cy", shot.y);
    set(scene.burst, "r", 22 * lerp(0.3, 1.9, flash));
    set(scene.burst, "opacity", flash > 0 && flash < 1 ? Math.min(flash * 4, 1 - flash) * 1.3 : 0);

    // The score pops up just after the ball goes in and fades with it.
    const pop = span(t, hit + 0.15, hit + 0.48);
    const grow = pop < 0.65 ? lerp(0.3, 1.14, pop / 0.65) : lerp(1.14, 1, (pop - 0.65) / 0.35);
    const scoreShown = Math.min(Math.min(pop * 1.6, 1), 1 - span(t, CLEAR, CLEAR + 0.4));
    set(scene.score, "transform", `translate(${scoreAt.x} ${scoreAt.y - 14}) scale(${grow.toFixed(3)}) translate(0 14)`);
    set(scene.score, "opacity", t < RESPOT ? scoreShown : 0);
};

/** The score sits on whichever side of the goal the ball is not resting on. */
const scoreSpot = (shot: Shot) => ({ x: shot.restX < (BACK.left + BACK.right) / 2 ? 230 : 150, y: 92 });

const prefersReducedMotion = () =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
        : false;

const NO_KICKERS: Kicker[] = [];

export const StadiumArt: React.FC<{
    /** Confirmed players in kicking order (kickersFrom). With none, the ball goes in on its own: "GOAL!". */
    kickers?: Kicker[];
}> = ({ kickers = NO_KICKERS }) => {
    const [play, setPlay] = useState({ turn: 0, shot: 0 });
    const [reduced, setReduced] = useState(prefersReducedMotion);

    const svgRef = useRef<SVGSVGElement>(null);
    const ballRef = useRef<SVGGElement>(null);
    const spinRef = useRef<SVGGElement>(null);
    const ballShadowRef = useRef<SVGEllipseElement>(null);
    const netRef = useRef<SVGGElement>(null);
    const burstRef = useRef<SVGCircleElement>(null);
    const scoreRef = useRef<SVGGElement>(null);
    const rig = useRef<Rig>({ roots: [], pelvises: [], leans: [] });

    // The clock reads these between renders.
    const latestKickers = useRef(kickers);
    latestKickers.current = kickers;
    const playRef = useRef(play);
    playRef.current = play;
    const clock = useRef(0);
    const seen = useRef<ReadonlySet<number>>(new Set());
    const nextUp = useRef<number | null>(null);

    const ids = kickers.map((k) => k.id).join(",");
    useEffect(() => {
        const now = latestKickers.current;
        // Somebody new said yes: they take the next kick rather than waiting out a whole round.
        // Not on the first list, which is everyone arriving at once.
        const fresh = seen.current.size > 0 ? now.find((k) => !seen.current.has(k.id)) : undefined;
        if (fresh) nextUp.current = fresh.id;
        seen.current = new Set(now.map((k) => k.id));
    }, [ids]);

    useEffect(() => {
        if (typeof window.matchMedia !== "function") return undefined;
        const query = window.matchMedia("(prefers-reduced-motion: reduce)");
        const onChange = () => setReduced(query.matches);
        query.addEventListener?.("change", onChange);
        return () => query.removeEventListener?.("change", onChange);
    }, []);

    const current = kickers.length ? play.turn % kickers.length : -1;
    const kicker = current >= 0 ? kickers[current] : undefined;
    const shot = SHOTS[reduced ? 0 : play.shot % SHOTS.length];
    const scoreAt = scoreSpot(shot);
    const shirtName = kicker ? shirtNameOf(kicker.name) : "";

    const draw = () =>
        drawFrame(
            clock.current,
            SHOTS[playRef.current.shot % SHOTS.length],
            rig.current,
            {
                ball: ballRef.current,
                spin: spinRef.current,
                ballShadow: ballShadowRef.current,
                net: netRef.current,
                burst: burstRef.current,
                score: scoreRef.current,
            },
            scoreSpot(SHOTS[playRef.current.shot % SHOTS.length]),
        );
    const drawRef = useRef(draw);
    drawRef.current = draw;

    // Each render can move the score or swap the kicker's drawing: pose them again before paint.
    useLayoutEffect(() => {
        if (!reduced) drawRef.current();
    });

    useEffect(() => {
        const svg = svgRef.current;
        if (reduced || !svg) return undefined;
        let frame = 0;
        let last = 0;
        let visible = true;

        const tick = (now: number) => {
            frame = 0;
            if (!visible) return;
            // A long gap (a background tab) resumes where it left off rather than skipping ahead.
            clock.current += Math.min(now - (last || now), 100) / 1000;
            last = now;
            if (clock.current >= TURN) {
                clock.current -= TURN;
                // On to the next player, and the next part of the goal.
                const list = latestKickers.current;
                const was = playRef.current;
                let turn = list.length ? ((was.turn % list.length) + 1) % list.length : 0;
                const queued = nextUp.current === null ? -1 : list.findIndex((k) => k.id === nextUp.current);
                nextUp.current = null;
                if (queued >= 0) turn = queued;
                const next = { turn, shot: (was.shot + 1) % SHOTS.length };
                playRef.current = next;
                setPlay(next);
            }
            drawRef.current();
            frame = requestAnimationFrame(tick);
        };
        const start = () => {
            if (!frame && visible) {
                last = 0;
                frame = requestAnimationFrame(tick);
            }
        };

        // Off screen (scrolled away, or hidden on narrow layouts) the clock stops.
        const observer =
            typeof IntersectionObserver === "function"
                ? new IntersectionObserver(([entry]) => {
                      visible = entry.isIntersecting;
                      start();
                  })
                : undefined;
        observer?.observe(svg);
        start();
        return () => {
            cancelAnimationFrame(frame);
            observer?.disconnect();
        };
    }, [reduced]);

    // Gathers the kicker's parts into the rig as they mount; the layered ones (drawn behind the ball
    // and in front of it) are kept in lists and moved together.
    const collect: Collect = (key) => (el) => {
        if (!el) return;
        const r = rig.current;
        if (key === "roots" || key === "pelvises" || key === "leans") {
            // Drops parts of a drawing since replaced (the art is redrawn when reduced motion changes).
            const list = (r[key] as SVGElement[]).filter((g) => g.isConnected);
            if (!list.includes(el)) list.push(el);
            r[key] = list as SVGGElement[];
        } else {
            (r as unknown as Record<string, SVGElement>)[key] = el;
        }
    };

    const hideKicker = !kicker || reduced;
    const number = current + 1;
    const tagText = `${shirtName} ${number}`;
    const tagWidth = tagText.length * 6.4 + 14;

    return (
        // Keyed so that turning reduced motion on or off redraws it from scratch rather than freezing a frame.
        <svg
            key={reduced ? "still" : "moving"}
            ref={svgRef}
            viewBox="0 0 520 160"
            preserveAspectRatio="xMidYMax meet"
            aria-hidden
            focusable="false"
        >
            <defs>
                <pattern id="mdc-net" width="8" height="8" patternUnits="userSpaceOnUse">
                    <path d="M8 0H0V8" fill="none" stroke="rgba(255,255,255,0.34)" strokeWidth="0.7" />
                </pattern>
                <radialGradient id="mdc-ball-shade" cx="36%" cy="30%" r="75%">
                    <stop offset="0%" stopColor="#FFFFFF" />
                    <stop offset="55%" stopColor="#E3E8EF" />
                    <stop offset="100%" stopColor="#7D889A" />
                </radialGradient>
                <radialGradient id="mdc-burst" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="rgba(255,255,255,0.95)" />
                    <stop offset="45%" stopColor="rgba(234,203,126,0.45)" />
                    <stop offset="100%" stopColor="rgba(234,203,126,0)" />
                </radialGradient>
                <radialGradient id="mdc-pool" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="rgba(210,255,215,0.28)" />
                    <stop offset="100%" stopColor="rgba(210,255,215,0)" />
                </radialGradient>
                <linearGradient id="mdc-kit" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#F0D48D" />
                    <stop offset="100%" stopColor="#B98F45" />
                </linearGradient>
                <clipPath id="mdc-ball-clip">
                    <circle cx={BALL.x} cy={BALL.y} r={BALL.r} />
                </clipPath>
                <filter id="mdc-glow" x="-20%" y="-20%" width="140%" height="140%">
                    <feGaussianBlur stdDeviation="2.2" result="b" />
                    <feMerge>
                        <feMergeNode in="b" />
                        <feMergeNode in="SourceGraphic" />
                    </feMerge>
                </filter>
                <filter id="mdc-blur">
                    <feGaussianBlur stdDeviation="3" />
                </filter>
                <filter id="mdc-soft">
                    <feGaussianBlur stdDeviation="1.6" />
                </filter>
            </defs>

            {/* Floodlight pool on the grass */}
            <ellipse cx="230" cy="140" rx="240" ry="24" fill="url(#mdc-pool)" />

            {/* Goal line and six-yard box, receding */}
            <g stroke="rgba(255,255,255,0.3)" strokeWidth="1.4" fill="none">
                <path d="M0 132 H520" />
                <path d="M46 132 L22 160 M334 132 L358 160" />
            </g>

            {/* Goal: net, back frame, struts, then the posts on top. The net gives where the ball hits it. */}
            <g ref={netRef}>
                <rect x="70" y="48" width="240" height="84" fill="url(#mdc-net)" />
                <g stroke="rgba(255,255,255,0.42)" strokeWidth="1.2" fill="none">
                    <path d="M94 58 H286 V124 M94 58 V124" />
                    <path d="M70 48 L94 58 M310 48 L286 58 M70 132 L94 124 M310 132 L286 124" />
                </g>
            </g>
            <path
                d="M70 132 V48 H310 V132"
                stroke="#FFFFFF"
                strokeWidth="5"
                strokeLinejoin="round"
                fill="none"
                filter="url(#mdc-glow)"
            />

            {/* The score: the kicker's place in the squad and the name on their shirt. With motion reduced, the
                ball is already in and the net counts the whole squad. */}
            <g ref={scoreRef} transform={`translate(${scoreAt.x} ${scoreAt.y})`}>
                <text className="mdc-shot__score" textAnchor="middle">
                    {reduced ? (
                        kickers.length ? (
                            <>
                                <tspan className="mdc-shot__num">{kickers.length}</tspan>
                                <tspan className="mdc-shot__unit" dx="5">IN</tspan>
                            </>
                        ) : (
                            <tspan className="mdc-shot__goal">GOAL!</tspan>
                        )
                    ) : kicker ? (
                        <>
                            <tspan className="mdc-shot__num">{number}</tspan>
                            <tspan className="mdc-shot__unit" dx="5">IN</tspan>
                        </>
                    ) : (
                        <tspan className="mdc-shot__goal">GOAL!</tspan>
                    )}
                </text>
                {!reduced && kicker && (
                    <text className="mdc-shot__name" y="17" textAnchor="middle" {...fitTo(shirtName, 14, 110)}>
                        {shirtName}
                    </text>
                )}
            </g>

            {/* Flash where the ball meets the net */}
            <circle ref={burstRef} cx={shot.x} cy={shot.y} r="22" fill="url(#mdc-burst)" opacity="0" />

            {/* The ball's shadow, then the kicker's far side: the ball passes between their legs' sides. */}
            <ellipse ref={ballShadowRef} cx={shot.restX} cy={NET_FLOOR + 1} rx={NET_R} ry="2" fill="rgba(0,0,0,0.6)" filter="url(#mdc-soft)" />
            <g visibility={hideKicker ? "hidden" : undefined}>
                <ellipse
                    ref={collect("shadow") as React.Ref<SVGEllipseElement>}
                    cx="0"
                    cy={GROUND}
                    rx="15"
                    ry="3"
                    fill="rgba(0,0,0,0.5)"
                    filter="url(#mdc-soft)"
                    opacity="0"
                />
                <g ref={collect("roots")} opacity="0">
                    <g ref={collect("pelvises")}>
                        <g ref={collect("leans")}>
                            <Arm side="f" collect={collect} />
                        </g>
                        <Leg side="f" collect={collect} />
                    </g>
                </g>
            </g>

            <g
                ref={ballRef}
                transform={`translate(${shot.restX} ${NET_FLOOR - NET_R}) scale(${NET_R / BALL.r}) translate(${-BALL.x} ${-BALL.y})`}
            >
                <BallArt ref={spinRef} />
            </g>

            {/* The kicker's near side, in front of the ball: shorts, shirt, planting leg, arm and head */}
            <g visibility={hideKicker ? "hidden" : undefined}>
                <g ref={collect("roots")} opacity="0">
                    <g ref={collect("pelvises")}>
                        <path d="M-9 -4 Q-10 8 -8 12 L9 12 Q11 6 10 -4 Z" fill={KIT.shorts} />
                        <g ref={collect("leans")}>
                            {/* Shirt, with the player's number on it */}
                            <path d="M-8 3 Q-10.5 -14 -8.5 -30 Q-7 -36 0 -36.5 Q7.5 -36 9.5 -30 Q11 -14 9.5 3 Z" fill="url(#mdc-kit)" />
                            <path d="M-5.5 -35.5 Q-4 -32 -1 -32" stroke={KIT.trim} strokeWidth="1.8" fill="none" strokeLinecap="round" />
                            <text className="mdc-kicker__shirt-num" x="1" y="-12" textAnchor="middle">
                                {number > 0 ? number : ""}
                            </text>
                        </g>
                        <Leg side="n" collect={collect} />
                        {/* The arm goes under the head: raised in profile it would cross the face. */}
                        <g ref={collect("leans")}>
                            <Arm side="n" collect={collect} />
                            <Head id={kicker?.id ?? 0} collect={collect} />
                        </g>
                    </g>
                </g>
            </g>

            {/* Who is taking this kick: their shirt name and number, over their head on the run-up */}
            <g ref={collect("tag") as React.Ref<SVGGElement>} visibility={hideKicker ? "hidden" : undefined} opacity="0">
                <rect x={-tagWidth / 2} y="8" width={tagWidth} height="14" rx="7" className="mdc-kicker__tag" />
                <text className="mdc-kicker__tag-text" y="18.4" textAnchor="middle">
                    {tagText}
                </text>
            </g>
        </svg>
    );
};
