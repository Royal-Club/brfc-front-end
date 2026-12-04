import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { serverTime } from "../../utils/matchTime";
import {
    BACK,
    GROUND,
    KEEPER,
    K_HIP,
    K_NECK,
    K_SHOULDER,
    K_THIGH,
    K_UPPER,
    K_WAIST,
    NET_FLOOR,
    NET_R,
    RESPOT,
    SHIN,
    SHOTS,
    STILL,
    STRIKE,
    THIGH,
    TORSO,
    TURN,
    UPPER_ARM,
    ballAt,
    crossTime,
    hitTime,
    keeperAt,
    keeperPlan,
    kickerAt,
    kickerJoints,
    lerp,
    netBulge,
    shouting,
    span,
} from "./matchdayMotion";
import type { Shot } from "./matchdayMotion";

// ─── The matchday shot ──────────────────────────────────────────────────────
// An original drawing (goal, net, ball, six-yard box) behind the matchday header. Decorative only.
// On a loop the squad take their kicks: each confirmed player, in the order they said yes, runs up,
// plants beside the ball and strikes it past the goalkeeper into the net, a different part of the goal
// each time, then celebrates while their place in the squad and their full name come up in the net
// ("3 IN"). The keeper dives every time, a hand's width short or the wrong way, and gets back up.
//
// Both players are jointed figures; matchdayMotion.ts poses them and moves the ball. One clock drives
// everything, so the boot, the ball, the keeper, the net and the score always agree; it pauses while
// the art is off screen. With reduced motion nothing moves: the ball is already in the net past the
// beaten keeper, and the whole squad's count shows. Styles: the mdc-shot rules in theme/matchdayCard.css.
//
// Lengths are SVG user units: the viewBox is 520 x 160.

/** The ball is drawn about this point at this size, then moved and scaled into place. */
const BALL = { x: 432, y: 110, r: 36 };

/** Every shot's keeper, worked out once. */
const KEEPER_PLANS = SHOTS.map(keeperPlan);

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

/** Characters that fit on one line of the name in the net. */
const NAME_LINE = 22;
/** Widest a line of the name may run: from its centre to the nearer post and back. */
const NAME_MAX = 150;

/** The scorer's full name for the net: one line, or two split at the space nearest the middle when it is long. */
const nameLines = (name: string): string[] => {
    const clean = name.replace(/\s+/g, " ").trim();
    if (clean.length <= NAME_LINE) return [clean];
    let split = -1;
    for (let i = 0; i < clean.length; i++) {
        if (clean[i] === " " && (split < 0 || Math.abs(i - clean.length / 2) < Math.abs(split - clean.length / 2))) split = i;
    }
    return split < 0 ? [clean] : [clean.slice(0, split), clean.slice(split + 1)];
};

/** Squeezes a line of text into `max` units when it would run wider, rather than cutting it off. */
const fitTo = (text: string, fontSize: number, max: number): React.SVGProps<SVGTextElement> =>
    text.length * fontSize * 0.6 > max ? { textLength: max, lengthAdjust: "spacingAndGlyphs" } : {};

// ─── The ball ───────────────────────────────────────────────────────────────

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

// ─── The kicker ─────────────────────────────────────────────────────────────
// Side on, facing the goal on our left. Limbs taper (thigh to knee, calf to ankle), the shirt has a
// chest and a back, and the far side of the body is a shade darker, so the figure reads as solid.

const SKIN = { near: "#B97A56", far: "#93603F", shade: "#A36A48", line: "#6E4129" };
const HAIR = "#1D1410";
const KIT = {
    shorts: "#14213D",
    shortsFar: "#0C1528",
    socks: "#EEF2F7",
    socksFar: "#BEC6D2",
    band: "#C6A15B",
    boots: "#0A0E16",
    stud: "#6B7383",
    sleeve: "#E4C373",
    sleeveFar: "#A57E3E",
    trim: "#0E1830",
};

/** Refs to every part of the kicker the clock moves; the parts drawn in both layers are kept in lists. */
interface KickerRig {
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
    head?: SVGGElement;
    mouthShut?: SVGElement;
    mouthOpen?: SVGElement;
    shadow?: SVGEllipseElement;
}

type Collect = (key: keyof KickerRig) => (el: SVGElement | null) => void;

/** A boot from the ankle: toe towards the goal, studs under the sole (their tips are where it meets the grass). */
const Boot: React.FC = () => (
    <>
        <path
            d="M3.2 -4.6 C4.9 -2.4 5 2.4 4.6 4.6 Q4.4 5.6 3 5.6 L-11.6 5.6 Q-14.8 5.4 -14.6 3.2 Q-14.2 1.2 -11 0.3 L-4.6 -1.8 Q-2.4 -5 0 -5.1 Z"
            fill={KIT.boots}
        />
        <path d="M-11.5 5.6 v1 M-7.5 5.6 v1 M-3.5 5.6 v1 M2.2 5.6 v1" stroke={KIT.stud} strokeWidth="1.4" />
        <path d="M-13.4 5.4 L4 5.4" stroke={KIT.band} strokeWidth="0.8" />
        <path d="M-9.4 2.6 Q-4 1.2 2.6 -2.4" stroke={KIT.band} strokeWidth="0.9" fill="none" strokeLinecap="round" />
    </>
);

/** A leg from the hip down: shorts over the thigh, bare knee, sock over shin pad and calf, boot. */
const Leg: React.FC<{ side: "n" | "f"; collect: Collect }> = ({ side, collect }) => {
    const far = side === "f";
    const skin = far ? SKIN.far : SKIN.near;
    return (
        <g ref={collect(far ? "fHip" : "nHip")}>
            {/* thigh: quads in front, hamstrings behind, narrowing to the knee */}
            <path d="M-6.4 4 C-7.8 12 -6.8 22 -4.6 29.5 Q0 33.6 4.4 29.6 C5.6 22 6.6 12 6.2 4 Z" fill={skin} />
            <path d="M-8.2 2 L8 2 L8.8 14.6 Q0 17.4 -8.6 13.8 Z" fill={far ? KIT.shortsFar : KIT.shorts} />
            <path d="M-8.6 13.8 Q0 17.4 8.8 14.6" stroke={KIT.band} strokeWidth="1.1" fill="none" />
            <g ref={collect(far ? "fKnee" : "nKnee")} transform={`translate(0 ${THIGH})`}>
                <path d="M-4.6 -2 C-4.9 1 -4.6 4 -4.3 7 L4.9 7 C5.3 3.5 5 0 4.2 -2.5 Z" fill={skin} />
                {/* sock: straight down the shin pad in front, the calf rounding it out behind */}
                <path d="M-4.4 5.5 C-5.2 12 -3.8 21 -2.6 29 L2.6 29.5 C3.6 22 6.6 14 5 5.5 Z" fill={far ? KIT.socksFar : KIT.socks} />
                <path d="M-4.5 6.2 L5 6.2 L5.2 9.2 L-4.6 9.2 Z" fill={KIT.band} />
                <g ref={collect(far ? "fAnkle" : "nAnkle")} transform={`translate(0 ${SHIN})`}>
                    <Boot />
                </g>
            </g>
        </g>
    );
};

/** An arm from the shoulder: sleeve, upper arm, forearm, fist. */
const Arm: React.FC<{ side: "n" | "f"; collect: Collect }> = ({ side, collect }) => {
    const far = side === "f";
    const skin = far ? SKIN.far : SKIN.near;
    return (
        <g ref={collect(far ? "fShoulder" : "nShoulder")} transform={`translate(0 ${-TORSO + 3})`}>
            <path d="M-3.3 5 C-3.9 11 -3.3 17 -2.7 21.5 L2.7 21.5 C3.4 16 4 10 3.5 5 Z" fill={skin} />
            <path d="M-5 -3.8 Q0 -6.4 5 -3.8 L5.2 9.6 Q0 11.2 -5 9.6 Z" fill={far ? KIT.sleeveFar : KIT.sleeve} />
            <path d="M-5 9.6 Q0 11.2 5.2 9.6" stroke={KIT.trim} strokeWidth="1.1" fill="none" />
            <g ref={collect(far ? "fElbow" : "nElbow")} transform={`translate(0 ${UPPER_ARM})`}>
                <circle r="2.7" fill={skin} />
                <path d="M-2.8 -0.5 C-3.2 5 -2.5 12 -2.1 16.5 L2.1 16.5 C2.7 11 3.4 5 2.8 -0.5 Z" fill={skin} />
                <ellipse cy="18.6" rx="3.1" ry="3.5" fill={skin} />
            </g>
        </g>
    );
};

/** Hair, from a few cuts, picked by player so the squad do not all look alike. Drawn about the head's centre. */
const HAIRCUTS = [
    // short crop
    "M-7.2 -4.6 C-7.4 -8.8 -3.6 -10.9 0.8 -10.7 C5 -10.5 8.3 -7.6 8.3 -3 C8.3 0.4 7.4 3 5.6 4.8 C5.4 2.4 4.6 0.6 3.4 -0.6 C2.4 -3.4 -1.4 -5.2 -7.2 -4.6 Z",
    // longer on top
    "M-7.6 -5 C-8 -9.6 -3 -12.6 1.6 -12 C6.2 -11.4 8.8 -7.8 8.2 -3.6 C7.8 -0.6 6.9 2.6 5.5 4.5 C5.1 2 4.2 0.2 3 -0.8 C2 -3.6 -2 -5.6 -7.6 -5 Z",
    // curls
    "M-7.4 -4.6 Q-8.8 -7.4 -6.6 -8.8 Q-6.4 -11.6 -3.2 -11.4 Q-1 -13.4 1.8 -12 Q4.6 -12.8 6.2 -10.4 Q9 -9.6 8.8 -6.6 Q10 -3.6 8.4 -1 Q8.4 2.6 5.6 4.6 Q5.2 1.8 3.2 -0.6 Q1.6 -3.8 -2.2 -4.6 Q-5 -5 -7.4 -4.6 Z",
    // swept fringe
    "M-8.2 -3.6 Q-8.6 -8.6 -4 -10.8 Q2 -12.6 6.4 -9.6 Q9 -7.2 8.4 -2.6 Q8 1.8 5.6 4.6 Q5 1.6 3.2 -0.6 Q0.8 -3.8 -3.4 -4.2 Q-6 -4.4 -8.2 -3.6 Z",
];

/** A head in profile, looking at the goal, drawn from the top of the neck (it nods about that point). */
const Head: React.FC<{ id: number; collect: Collect }> = ({ id, collect }) => {
    const beard = Math.floor(id / HAIRCUTS.length) % 3 === 0;
    return (
        <g transform="translate(-0.6 -8.6)">
            <path
                d="M0.6 -9.8 C-3.4 -9.9 -6.2 -7.6 -7.4 -4.6 L-7.9 -2.6 Q-7.6 -1.9 -7.5 -1.4 L-10 1.5 Q-10 2.4 -8.1 2.6 L-8.3 3.6 Q-7.5 4.2 -8.1 5 Q-7.2 5.6 -7.4 6 L-7.7 7.2 Q-7.4 8.4 -6 8.5 C-4 8.7 -1.5 8.4 1 7.4 L5.2 5 C7.8 2.4 8.2 -3.2 6.6 -6.2 C5.2 -8.8 3 -9.8 0.6 -9.8 Z"
                fill={SKIN.near}
            />
            <path d={HAIRCUTS[Math.abs(id) % HAIRCUTS.length]} fill={HAIR} />
            {beard && <path d="M-7.6 4.2 Q-7.4 8.6 -5.6 8.8 Q-1.2 9 1.4 7.2 L4.4 5 Q2.8 6.2 0.4 5.4 Q-2.4 4.4 -4.6 4.8 Q-6.2 5 -7.6 4.2 Z" fill={HAIR} />}
            <path d="M0.6 -2.6 C2.8 -3.2 3.4 -0.6 3 1.2 C2.7 2.6 1.4 2.8 0.8 2 Z" fill={SKIN.shade} stroke={SKIN.line} strokeWidth="0.6" />
            <path d="M-7.4 -3.9 L-4.2 -4.3" stroke={HAIR} strokeWidth="1.1" strokeLinecap="round" />
            <ellipse cx="-5.3" cy="-1.7" rx="1.1" ry="0.8" fill="#14100E" />
            <path ref={collect("mouthShut")} d="M-8.1 4.3 L-6.3 4.4" stroke="#4A2617" strokeWidth="0.9" strokeLinecap="round" />
            <ellipse ref={collect("mouthOpen")} cx="-7.3" cy="4.7" rx="1.5" ry="2" fill="#3A1A10" opacity="0" />
        </g>
    );
};

// ─── The goalkeeper ─────────────────────────────────────────────────────────
// Facing us from his line in a kit that stands out from the kicker's, long sleeves and big gloves.
// Drawn at full size about his pelvis; the clock scales him down to stand in the goal.

const KEEPER_KIT = { shirt: "#F08A3C", shade: "#B9561F", shorts: "#17171F", socks: "#EE8436", glove: "#F4F6F8", strap: "#F08A3C", boots: "#0A0E16" };
const KEEPER_SKIN = { base: "#C68B62", shade: "#A8714D" };

const KEEPER_PARTS = ["root", "torso", "head", "lHip", "lThigh", "lKnee", "rHip", "rThigh", "rKnee", "lArm", "lElbow", "rArm", "rElbow"] as const;
type KeeperPart = (typeof KEEPER_PARTS)[number];
/** He is drawn twice, behind the ball and in front of it; each part's two copies move together. */
type KeeperRig = Record<KeeperPart, SVGGElement[]>;
type KeeperCollect = (key: KeeperPart) => (el: SVGGElement | null) => void;

const KeeperLeg: React.FC<{ side: "l" | "r"; collect: KeeperCollect }> = ({ side, collect }) => {
    const l = side === "l";
    return (
        <g ref={collect(l ? "lHip" : "rHip")} transform={`translate(${l ? -K_HIP : K_HIP} 0)`}>
            <g ref={collect(l ? "lThigh" : "rThigh")}>
                <path d="M-5.6 6 C-6.1 15 -5 24 -4.3 31 L4.3 31 C5 24 6.1 15 5.6 6 Z" fill={KEEPER_SKIN.base} />
                <path d="M-6.6 -3 L6.6 -3 L7.2 13 Q0 14.6 -7.2 13 Z" fill={KEEPER_KIT.shorts} />
            </g>
            <g ref={collect(l ? "lKnee" : "rKnee")} transform={`translate(0 ${K_THIGH})`}>
                <path d="M-4.5 -1.5 C-4.9 2 -4.7 5 -4.5 7 L4.5 7 C4.7 5 4.9 2 4.5 -1.5 Z" fill={KEEPER_SKIN.base} />
                <path d="M-4.6 5 C-5.2 12 -4.1 21 -3 28 L3 28 C4.1 21 5.2 12 4.6 5 Z" fill={KEEPER_KIT.socks} />
                <path d="M-4.7 5.4 L4.7 5.4 L4.8 8 L-4.8 8 Z" fill={KEEPER_KIT.shorts} />
                <path d="M-3.9 26.5 L3.9 26.5 L4.8 32.6 Q4.8 35 2.6 35 L-2.6 35 Q-4.8 35 -4.8 32.6 Z" fill={KEEPER_KIT.boots} />
            </g>
        </g>
    );
};

const KeeperArm: React.FC<{ side: "l" | "r"; collect: KeeperCollect }> = ({ side, collect }) => {
    const l = side === "l";
    return (
        <g ref={collect(l ? "lArm" : "rArm")} transform={`translate(${l ? -K_SHOULDER.x : K_SHOULDER.x} ${K_SHOULDER.y})`}>
            <path d="M-4.4 -3 Q0 -5.8 4.4 -3 L3.7 21.6 L-3.7 21.6 Z" fill={KEEPER_KIT.shirt} />
            <g ref={collect(l ? "lElbow" : "rElbow")} transform={`translate(0 ${K_UPPER})`}>
                <circle r="3.6" fill={KEEPER_KIT.shirt} />
                <path d="M-3.6 -0.5 L3.6 -0.5 L3 14.5 L-3 14.5 Z" fill={KEEPER_KIT.shade} />
                <rect x="-5" y="13" width="10" height="11.5" rx="3.6" fill={KEEPER_KIT.glove} />
                <rect x="-3.8" y="14.6" width="7.6" height="2.8" rx="1.2" fill={KEEPER_KIT.strap} />
            </g>
        </g>
    );
};

const KeeperFigure: React.FC<{ collect: KeeperCollect }> = ({ collect }) => (
    <g ref={collect("root")} transform={`translate(${KEEPER.x} ${KEEPER.ground - 34}) scale(${KEEPER.scale})`}>
        <KeeperLeg side="l" collect={collect} />
        <KeeperLeg side="r" collect={collect} />
        <path d="M-10.6 -3 L10.6 -3 L11.2 9 L-11.2 9 Z" fill={KEEPER_KIT.shorts} />
        <g ref={collect("torso")}>
            <path d="M-3.3 -32 L3.3 -32 L3.5 -40 L-3.5 -40 Z" fill={KEEPER_SKIN.shade} />
            <path
                d="M-9.8 4.5 L-10.8 -12 Q-12.4 -26 -13.8 -30.5 Q-10 -34.8 -4.3 -35.6 L4.3 -35.6 Q10 -34.8 13.8 -30.5 Q12.4 -26 10.8 -12 L9.8 4.5 Z"
                fill={KEEPER_KIT.shirt}
            />
            <path d="M4.6 -35.4 Q10 -34.8 13.8 -30.5 Q12.4 -26 10.8 -12 L9.8 4.5 L5.4 4.5 Q6.6 -16 4.6 -35.4 Z" fill={KEEPER_KIT.shade} opacity="0.45" />
            <path d="M-11.8 -23 L11.8 -23 L11.3 -19 L-11.3 -19 Z" fill="rgba(0,0,0,0.2)" />
            <path d="M-4.3 -35.6 Q0 -30.6 4.3 -35.6" stroke="#2A1A12" strokeWidth="1.6" fill="none" />
            <text className="mdc-keeper__num" x="0" y="-6" textAnchor="middle">
                1
            </text>
            <KeeperArm side="l" collect={collect} />
            <KeeperArm side="r" collect={collect} />
            <g ref={collect("head")}>
                <ellipse cx="-7.3" cy="-46" rx="1.7" ry="2.5" fill={KEEPER_SKIN.shade} />
                <ellipse cx="7.3" cy="-46" rx="1.7" ry="2.5" fill={KEEPER_SKIN.shade} />
                <ellipse cx="0" cy="-46" rx="7.3" ry="8.8" fill={KEEPER_SKIN.base} />
                <path d="M-7.5 -46.5 Q-8.4 -55.8 0 -56.2 Q8.4 -55.8 7.5 -46.5 Q6.4 -51.6 0 -51.8 Q-6.4 -51.6 -7.5 -46.5 Z" fill={HAIR} />
                <path d="M-4.4 -48.8 L-1.6 -48.4 M1.6 -48.4 L4.4 -48.8" stroke={HAIR} strokeWidth="1" strokeLinecap="round" />
                <circle cx="-2.8" cy="-46.4" r="0.95" fill="#14100E" />
                <circle cx="2.8" cy="-46.4" r="0.95" fill="#14100E" />
                <path d="M-1.8 -41.4 Q0 -40.8 1.8 -41.4" stroke="#5A2E1C" strokeWidth="0.9" fill="none" strokeLinecap="round" />
            </g>
        </g>
    </g>
);

// ─── Drawing ────────────────────────────────────────────────────────────────

interface SceneRefs {
    ball?: SVGGElement | null;
    spin?: SVGGElement | null;
    ballShadow?: SVGEllipseElement | null;
    streak?: SVGPathElement | null;
    net?: SVGGElement | null;
    bulge?: SVGGElement | null;
    bulgeMesh?: SVGGElement | null;
    burst?: SVGCircleElement | null;
    score?: SVGGElement | null;
    keeperBack?: SVGGElement | null;
    keeperFront?: SVGGElement | null;
}

const f2 = (v: number) => v.toFixed(2);

/** Draws one frame: the kicker, the keeper, the ball, the net, the flash and the score. */
const drawFrame = (t: number, shotIndex: number, kicker: KickerRig, keeper: KeeperRig, scene: SceneRefs) => {
    const shot = SHOTS[shotIndex];
    const set = (el: Element | null | undefined, attr: string, value: string | number) => {
        if (el) el.setAttribute(attr, typeof value === "number" ? f2(value) : value);
    };
    const setAll = (els: Element[], attr: string, value: string) => els.forEach((el) => el.setAttribute(attr, value));

    // The kicker
    const { pose, hipsY, facing, shown } = kickerAt(t);
    const j = kickerJoints(pose);
    kicker.roots.forEach((g) => {
        set(g, "transform", `translate(${f2(pose.x)} 0) scale(${facing.toFixed(3)} 1)`);
        set(g, "opacity", shown);
    });
    setAll(kicker.pelvises, "transform", `translate(0 ${f2(hipsY)})`);
    setAll(kicker.leans, "transform", `rotate(${f2(pose.lean)})`);
    set(kicker.nHip, "transform", `translate(${f2(j.nearHip.x)} ${f2(j.nearHip.y)}) rotate(${f2(pose.nh)})`);
    set(kicker.nKnee, "transform", `translate(0 ${THIGH}) rotate(${f2(-pose.nk)})`);
    set(kicker.nAnkle, "transform", `translate(0 ${SHIN}) rotate(${f2(-pose.na)})`);
    set(kicker.fHip, "transform", `translate(${f2(j.farHip.x)} ${f2(j.farHip.y)}) rotate(${f2(pose.fh)})`);
    set(kicker.fKnee, "transform", `translate(0 ${THIGH}) rotate(${f2(-pose.fk)})`);
    set(kicker.fAnkle, "transform", `translate(0 ${SHIN}) rotate(${f2(-pose.fa)})`);
    set(kicker.nShoulder, "transform", `translate(${f2(j.nearShoulder.x)} ${f2(j.nearShoulder.y)}) rotate(${f2(pose.ns)})`);
    set(kicker.nElbow, "transform", `translate(0 ${UPPER_ARM}) rotate(${f2(pose.ne)})`);
    set(kicker.fShoulder, "transform", `translate(${f2(j.farShoulder.x)} ${f2(j.farShoulder.y)}) rotate(${f2(pose.fs)})`);
    set(kicker.fElbow, "transform", `translate(0 ${UPPER_ARM}) rotate(${f2(pose.fe)})`);
    set(kicker.head, "transform", `translate(0.2 ${-TORSO - 6.5}) rotate(${f2(pose.head)})`);
    const shout = shouting(t);
    set(kicker.mouthShut, "opacity", shout ? 0 : 1);
    set(kicker.mouthOpen, "opacity", shout ? 1 : 0);
    const air = Math.max(0, pose.lift);
    set(kicker.shadow, "cx", pose.x);
    set(kicker.shadow, "rx", 16 * (1 - air / 50));
    set(kicker.shadow, "opacity", shown * (1 - air / 40));

    // The keeper, in front of the ball once it is past him
    const kf = keeperAt(t, KEEPER_PLANS[shotIndex]);
    const kp = kf.pose;
    const s = KEEPER.scale;
    setAll(keeper.root, "transform", `translate(${f2(kf.x)} ${f2(kf.y)}) scale(${f2(kf.mirror * s)} ${s}) rotate(${f2(kp.roll)})`);
    setAll(keeper.torso, "transform", `rotate(${f2(kp.bend)} ${K_WAIST.x} ${K_WAIST.y})`);
    setAll(keeper.head, "transform", `rotate(${f2(kp.head)} ${K_NECK.x} ${K_NECK.y})`);
    setAll(keeper.lHip, "transform", `translate(${-K_HIP} 0) rotate(${f2(kp.lh)})`);
    setAll(keeper.rHip, "transform", `translate(${K_HIP} 0) rotate(${f2(-kp.rh)})`);
    setAll(keeper.lThigh, "transform", `scale(1 ${kp.fold.toFixed(3)})`);
    setAll(keeper.rThigh, "transform", `scale(1 ${kp.fold.toFixed(3)})`);
    setAll(keeper.lKnee, "transform", `translate(0 ${f2(K_THIGH * kp.fold)}) rotate(${f2(-kp.lk)})`);
    setAll(keeper.rKnee, "transform", `translate(0 ${f2(K_THIGH * kp.fold)}) rotate(${f2(kp.rk)})`);
    setAll(keeper.lArm, "transform", `translate(${-K_SHOULDER.x} ${K_SHOULDER.y}) rotate(${f2(kp.ls)})`);
    setAll(keeper.rArm, "transform", `translate(${K_SHOULDER.x} ${K_SHOULDER.y}) rotate(${f2(-kp.rs)})`);
    setAll(keeper.lElbow, "transform", `translate(0 ${K_UPPER}) rotate(${f2(kp.le)})`);
    setAll(keeper.rElbow, "transform", `translate(0 ${K_UPPER}) rotate(${f2(-kp.re)})`);
    const beaten = t >= crossTime(shot) && t < RESPOT;
    set(scene.keeperBack, "visibility", beaten ? "hidden" : "visible");
    set(scene.keeperFront, "visibility", beaten ? "visible" : "hidden");

    // The ball, squashed for a moment off the boot, and its shadow
    const ball = ballAt(t, shot);
    const k = ball.r / BALL.r;
    const sq = ball.squash;
    set(
        scene.ball,
        "transform",
        `translate(${f2(ball.x)} ${f2(ball.y)}) rotate(${f2(ball.heading)}) scale(${(k * (1 + 0.2 * sq)).toFixed(4)} ${(k * (1 - 0.16 * sq)).toFixed(4)}) rotate(${f2(-ball.heading)}) translate(${-BALL.x} ${-BALL.y})`,
    );
    set(scene.ball, "opacity", ball.opacity);
    set(scene.spin, "transform", `rotate(${ball.spin.toFixed(1)} ${BALL.x} ${BALL.y})`);
    const height = ball.floor - (ball.y + ball.r);
    set(scene.ballShadow, "cx", ball.x);
    set(scene.ballShadow, "cy", ball.floor);
    set(scene.ballShadow, "rx", ball.r * 0.95);
    set(scene.ballShadow, "ry", ball.r * 0.22);
    set(scene.ballShadow, "opacity", ball.opacity * 0.6 * Math.max(0.12, 1 - height / 50));

    // A short streak behind it while it flies
    const hit = hitTime(shot);
    if (t > STRIKE && t < hit) {
        const tail = ballAt(Math.max(STRIKE, t - 0.06), shot);
        const dx = ball.x - tail.x;
        const dy = ball.y - tail.y;
        const len = Math.hypot(dx, dy) || 1;
        const w = ball.r * 0.8;
        const px = (-dy / len) * w;
        const py = (dx / len) * w;
        set(scene.streak, "d", `M${f2(tail.x)} ${f2(tail.y)} L${f2(ball.x + px)} ${f2(ball.y + py)} L${f2(ball.x - px)} ${f2(ball.y - py)} Z`);
        set(scene.streak, "opacity", 0.3 * (1 - span(t, hit - 0.12, hit)));
    } else set(scene.streak, "opacity", 0);

    // The net bellies back where the ball hits it and springs back; the frame shudders, a flash goes off.
    const bulge = netBulge(t, shot);
    set(scene.bulge, "transform", `translate(${shot.x} ${shot.y})`);
    set(scene.bulge, "opacity", Math.min(1, Math.abs(bulge) * 1.5));
    set(scene.bulgeMesh, "transform", `scale(${(1 - 0.34 * bulge).toFixed(4)}) translate(${-shot.x} ${-shot.y})`);
    const since = t - hit;
    const give = since > 0 && since < 0.6 ? 1 - 0.04 * Math.exp(-6 * since) * Math.sin(2 * Math.PI * 2.5 * since) : 1;
    set(scene.net, "transform", `translate(${shot.x} ${shot.y}) scale(${give.toFixed(4)}) translate(${-shot.x} ${-shot.y})`);
    const flash = span(t, hit - 0.03, hit + 0.45);
    set(scene.burst, "cx", shot.x - 4);
    set(scene.burst, "cy", shot.y);
    set(scene.burst, "r", 22 * lerp(0.3, 1.9, flash));
    set(scene.burst, "opacity", flash > 0 && flash < 1 ? Math.min(flash * 4, 1 - flash) * 1.3 : 0);

    // The score pops up just after the ball goes in and fades with it.
    const scoreAt = scoreSpot(shot);
    const pop = span(t, hit + 0.15, hit + 0.48);
    const grow = pop < 0.65 ? lerp(0.3, 1.14, pop / 0.65) : lerp(1.14, 1, (pop - 0.65) / 0.35);
    const scoreShown = Math.min(Math.min(pop * 1.6, 1), ball.opacity);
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
    const streakRef = useRef<SVGPathElement>(null);
    const netRef = useRef<SVGGElement>(null);
    const bulgeRef = useRef<SVGGElement>(null);
    const bulgeMeshRef = useRef<SVGGElement>(null);
    const burstRef = useRef<SVGCircleElement>(null);
    const scoreRef = useRef<SVGGElement>(null);
    const keeperBackRef = useRef<SVGGElement>(null);
    const keeperFrontRef = useRef<SVGGElement>(null);
    const rig = useRef<KickerRig>({ roots: [], pelvises: [], leans: [] });
    const keeperRig = useRef<KeeperRig>(Object.fromEntries(KEEPER_PARTS.map((p) => [p, []])) as unknown as KeeperRig);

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
    const shotIndex = reduced ? 0 : play.shot % SHOTS.length;
    const shot = SHOTS[shotIndex];
    const scoreAt = scoreSpot(shot);
    const scorerName = !reduced && kicker ? nameLines(kicker.name) : [];

    const draw = () =>
        drawFrame(reduced ? STILL : clock.current, reduced ? 0 : playRef.current.shot % SHOTS.length, rig.current, keeperRig.current, {
            ball: ballRef.current,
            spin: spinRef.current,
            ballShadow: ballShadowRef.current,
            streak: streakRef.current,
            net: netRef.current,
            bulge: bulgeRef.current,
            bulgeMesh: bulgeMeshRef.current,
            burst: burstRef.current,
            score: scoreRef.current,
            keeperBack: keeperBackRef.current,
            keeperFront: keeperFrontRef.current,
        });
    const drawRef = useRef(draw);
    drawRef.current = draw;

    // Each render can move the score or swap the kicker's drawing: pose them again before paint. With
    // reduced motion this is the only drawing: the one still moment.
    useLayoutEffect(() => {
        drawRef.current();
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
    const keeperCollect: KeeperCollect = (key) => (el) => {
        if (!el) return;
        const list = keeperRig.current[key].filter((g) => g.isConnected);
        if (!list.includes(el)) list.push(el);
        keeperRig.current[key] = list;
    };

    const hideKicker = !kicker || reduced;
    const number = current + 1;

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
                {/* The pocket the ball punches in the net: darker towards the middle, where it is deepest. */}
                <radialGradient id="mdc-pocket" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="rgba(2,6,12,0.7)" />
                    <stop offset="100%" stopColor="rgba(2,6,12,0)" />
                </radialGradient>
                <radialGradient id="mdc-pocket-fade" cx="50%" cy="50%" r="50%">
                    <stop offset="55%" stopColor="#FFFFFF" />
                    <stop offset="100%" stopColor="#000000" />
                </radialGradient>
                <mask id="mdc-pocket-mask" maskUnits="userSpaceOnUse" x="-32" y="-32" width="64" height="64">
                    <circle r="30" fill="url(#mdc-pocket-fade)" />
                </mask>
                {/* Shirt lit from the front: the chest catches the floodlights, the back falls into shade. */}
                <linearGradient id="mdc-kit" x1="0" y1="0" x2="1" y2="0.35">
                    <stop offset="0%" stopColor="#F3D894" />
                    <stop offset="60%" stopColor="#D6AF5E" />
                    <stop offset="100%" stopColor="#A98140" />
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
            {/* Where the ball hits, the mesh is pushed back: drawn smaller there, over a shadowed pocket. */}
            <g ref={bulgeRef} transform={`translate(${shot.x} ${shot.y})`} opacity="0">
                <g mask="url(#mdc-pocket-mask)">
                    <circle r="30" fill="url(#mdc-pocket)" />
                    <g ref={bulgeMeshRef} transform={`translate(${-shot.x} ${-shot.y})`}>
                        <rect x="70" y="48" width="240" height="84" fill="url(#mdc-net)" />
                    </g>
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

            {/* The score: the kicker's place in the squad and their full name. A name on two lines takes the
                score up a little and down a size, so it stays under the crossbar and above a keeper lying on his
                line. With motion reduced, the ball is already in and the net counts the whole squad. */}
            <g ref={scoreRef} transform={`translate(${scoreAt.x} ${scoreAt.y})`}>
                <g transform={scorerName.length > 1 ? "translate(0 -10) scale(0.88)" : undefined}>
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
                    {scorerName.map((line, i) => (
                        <text key={i} className="mdc-shot__name" y={17 + 14 * i} textAnchor="middle" {...fitTo(line, 13, NAME_MAX)}>
                            {line}
                        </text>
                    ))}
                </g>
            </g>

            {/* Flash where the ball meets the net */}
            <circle ref={burstRef} cx={shot.x} cy={shot.y} r="22" fill="url(#mdc-burst)" opacity="0" />

            {/* The keeper while the ball is still coming at him: it passes in front of him. */}
            <g ref={keeperBackRef}>
                <KeeperFigure collect={keeperCollect} />
            </g>

            {/* The ball's shadow, then the kicker's far side: the ball passes between their legs' sides. */}
            <ellipse ref={ballShadowRef} cx={shot.restX} cy={NET_FLOOR + 1} rx={NET_R} ry="2" fill="rgba(0,0,0,0.6)" filter="url(#mdc-soft)" />
            <g visibility={hideKicker ? "hidden" : undefined}>
                <ellipse
                    ref={collect("shadow") as React.Ref<SVGEllipseElement>}
                    cx="0"
                    cy={GROUND}
                    rx="16"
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

            <path ref={streakRef} fill="rgba(255,255,255,0.9)" opacity="0" />
            <g
                ref={ballRef}
                transform={`translate(${shot.restX} ${NET_FLOOR - NET_R}) scale(${NET_R / BALL.r}) translate(${-BALL.x} ${-BALL.y})`}
            >
                <BallArt ref={spinRef} />
            </g>

            {/* The keeper once the ball is past him, so it drops into the net behind him. */}
            <g ref={keeperFrontRef} visibility="hidden">
                <KeeperFigure collect={keeperCollect} />
            </g>

            {/* The kicker's near side, in front of the ball: shorts, shirt, planting leg, arm and head */}
            <g visibility={hideKicker ? "hidden" : undefined}>
                <g ref={collect("roots")} opacity="0">
                    <g ref={collect("pelvises")}>
                        <path d="M-9.4 -5 Q-10.4 6 -8.6 12.5 L9.4 12.5 Q11.4 5 10.4 -5 Z" fill={KIT.shorts} />
                        <g ref={collect("leans")}>
                            {/* Shirt: chest in front, shoulder blades behind, hanging over the shorts */}
                            <path
                                d="M-7.6 4.5 C-8.8 -6 -9.6 -18 -9 -27 Q-8.4 -34.4 -3.8 -37 L3.4 -37 Q8.4 -34.8 8.8 -28 C9.2 -18 8.6 -6 7.8 4.5 Q0 6.4 -7.6 4.5 Z"
                                fill="url(#mdc-kit)"
                            />
                            <path d="M1.2 -31 C0.6 -19 1 -7 1.6 4.8" stroke={KIT.trim} strokeWidth="0.9" opacity="0.35" fill="none" />
                            <path d="M-3.6 -35 L-3.2 -41.8 L3.4 -42.2 L4.4 -35 Z" fill={SKIN.shade} />
                            <path d="M-4.4 -36.4 Q-3 -33 -0.2 -32.6" stroke={KIT.trim} strokeWidth="1.6" fill="none" strokeLinecap="round" />
                            <text className="mdc-kicker__shirt-num" x="-1" y="-13" textAnchor="middle">
                                {number > 0 ? number : ""}
                            </text>
                        </g>
                        <Leg side="n" collect={collect} />
                        {/* The arm goes under the head: raised in profile it would cross the face. */}
                        <g ref={collect("leans")}>
                            <Arm side="n" collect={collect} />
                            <g ref={collect("head") as React.Ref<SVGGElement>} transform={`translate(0.2 ${-TORSO - 6.5})`}>
                                <Head id={kicker?.id ?? 0} collect={collect} />
                            </g>
                        </g>
                    </g>
                </g>
            </g>
        </svg>
    );
};
