// ─── Matchday shot: motion ──────────────────────────────────────────────────
// The maths behind MatchdayShot.tsx, kept apart from the drawing: where the ball is, and how the
// kicker and the goalkeeper are posed, at any moment of a turn. Nothing here touches the DOM.
//
// Both players are jointed figures posed from key poses. Every joint follows a smooth curve through
// its keys (monotone cubic: the body never stops dead at a key, and never swings past one), a foot
// that carries weight is pinned to the grass by solving the leg for it (two-bone IK), and the strike
// puts the boot on the ball at the instant the ball leaves.
//
// Lengths are SVG user units of the 520 x 160 scene; angles are degrees; times are seconds into a turn.

// ─── Helpers ────────────────────────────────────────────────────────────────

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => v * v * (3 - 2 * v);
/** How far `t` is through [a, b], 0 to 1. */
export const span = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
export const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const wrap = (v: number) => v - Math.floor(v);

/** The point (x, y) turned by `d` degrees, the way SVG's rotate() turns it. */
const turn = (x: number, y: number, d: number) => {
    const c = Math.cos(rad(d));
    const s = Math.sin(rad(d));
    return { x: x * c - y * s, y: x * s + y * c };
};

/** A limb of length `len` hanging from the origin and swung by `d` degrees: where its far end is. */
const swing = (len: number, d: number) => ({ x: -len * Math.sin(rad(d)), y: len * Math.cos(rad(d)) });

// ─── Curves ─────────────────────────────────────────────────────────────────

interface Curve {
    t: number[];
    v: number[];
    m: number[];
}

/** A monotone cubic through (t, v): continuous speed through every key, no overshoot between them. */
const curve = (t: number[], v: number[]): Curve => {
    const n = t.length;
    const d = t.slice(0, -1).map((_, i) => (v[i + 1] - v[i]) / (t[i + 1] - t[i]));
    const m = v.map((_, i) => {
        if (i === 0) return d[0];
        if (i === n - 1) return d[n - 2];
        // A turning point (or a hold) has no speed; elsewhere the slopes either side are blended.
        return d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
    });
    // Fritsch–Carlson: tames tangents that would carry the curve past the next key.
    d.forEach((di, i) => {
        if (di === 0) {
            m[i] = 0;
            m[i + 1] = 0;
            return;
        }
        const a = m[i] / di;
        const b = m[i + 1] / di;
        const s = a * a + b * b;
        if (s > 9) {
            const k = 3 / Math.sqrt(s);
            m[i] = k * a * di;
            m[i + 1] = k * b * di;
        }
    });
    return { t, v, m };
};

const sample = ({ t, v, m }: Curve, x: number) => {
    const n = t.length;
    if (x <= t[0]) return v[0];
    if (x >= t[n - 1]) return v[n - 1];
    let i = 0;
    while (x > t[i + 1]) i++;
    const h = t[i + 1] - t[i];
    const s = (x - t[i]) / h;
    const s2 = s * s;
    const s3 = s2 * s;
    return (2 * s3 - 3 * s2 + 1) * v[i] + (s3 - 2 * s2 + s) * h * m[i] + (3 * s2 - 2 * s3) * v[i + 1] + (s3 - s2) * h * m[i + 1];
};

/** A curve over a repeating cycle, phase 0 to 1. */
const loop = (p: number[], v: number[]) => {
    const n = p.length;
    return curve([p[n - 2] - 1, p[n - 1] - 1, ...p, p[0] + 1, p[1] + 1], [v[n - 2], v[n - 1], ...v, v[0], v[1]]);
};

type Keys<C extends string> = { t: number; pose: Record<C, number> }[];

const curvesOf = <C extends string>(keys: Keys<C>, channels: readonly C[]) =>
    Object.fromEntries(channels.map((c) => [c, curve(keys.map((k) => k.t), keys.map((k) => k.pose[c]))])) as Record<C, Curve>;

const sampleAll = <C extends string>(curves: Record<C, Curve>, channels: readonly C[], t: number) =>
    Object.fromEntries(channels.map((c) => [c, sample(curves[c], t)])) as Record<C, number>;

const mix = <C extends string>(a: Record<C, number>, b: Record<C, number>, u: number, channels: readonly C[]) =>
    Object.fromEntries(channels.map((c) => [c, lerp(a[c], b[c], u)])) as Record<C, number>;

// ─── Scene ──────────────────────────────────────────────────────────────────

/** Grass under the kicker and the ball's spot; nearer the viewer than the goal line (y 132). */
export const GROUND = 155;
/** The ball at rest on its spot. */
const SPOT = { x: 398, y: 145, r: 10 };
/** Floor of the net at the back of the goal, and the ball's size once it is back there. */
export const NET_FLOOR = 124;
export const NET_R = 7.8;
/** Where the back of the goal is, for the score to sit inside. */
export const BACK = { left: 94, right: 286 };
/** How fast a ball drops in the net, units/s², and how much of its speed a bounce keeps. */
const GRAVITY = 1400;
const BOUNCE = 0.35;

export interface Shot {
    /** Where the ball meets the net. */
    x: number;
    y: number;
    /** How far the flight rises above the higher end of it: a lofted strike or a drive. */
    lift: number;
    /** Where it ends up on the floor of the net. */
    restX: number;
    /**
     * How the goalkeeper is beaten: which way he dives (-1 to our left) and how high, and whether his
     * gloves go for the ball and fall just short. Otherwise the ball goes over or under him, or he has
     * gone the wrong way: it comes in from our right, so on its way to our left it crosses in front of
     * him, and must not seem to pass through his hands.
     */
    keeper: { dive: -1 | 1; height: "high" | "mid" | "low"; reach?: boolean };
}

/**
 * Every goal goes somewhere else, in this order. Each flight stays under the crossbar (y 48) once it
 * is across the right post (x 310), and every resting place leaves room for the score beside it.
 */
export const SHOTS: Shot[] = [
    { x: 110, y: 70, lift: 22, restX: 112, keeper: { dive: -1, height: "mid" } }, // top left, over his dive
    { x: 268, y: 113, lift: 6, restX: 264, keeper: { dive: 1, height: "low", reach: true } }, // bottom right, past his gloves
    { x: 270, y: 70, lift: 18, restX: 266, keeper: { dive: 1, height: "high", reach: true } }, // top right, past his fingertips
    { x: 236, y: 66, lift: 20, restX: 234, keeper: { dive: -1, height: "mid" } }, // high, right of centre, as he guesses left
    { x: 186, y: 66, lift: 22, restX: 152, keeper: { dive: -1, height: "mid" } }, // chipped down the middle as he dives
    { x: 122, y: 92, lift: 12, restX: 120, keeper: { dive: -1, height: "low" } }, // left, half height, over him as he goes low
    { x: 256, y: 90, lift: 12, restX: 252, keeper: { dive: 1, height: "mid", reach: true } }, // right, half height, just past him
];

// ─── Timing, seconds into a turn ────────────────────────────────────────────

/** The last stride lands the planting foot beside the ball. */
const PLANT = 0.66;
/** Boot meets ball. */
export const STRIKE = 0.88;
/** After the celebration the kicker turns round and jogs off. */
const TURN_ROUND = STRIKE + 1.56;
const JOG = STRIKE + 1.74;
const GONE = STRIKE + 2.86;
/** The ball and score fade from the net, and the ball is put back on its spot. */
const CLEAR = 4.1;
export const RESPOT = 4.6;
/** One player's turn, from the run-up to the keeper back on his line. */
export const TURN = 6.0;
/** With reduced motion the picture holds this moment: ball in the net, keeper beaten. */
export const STILL = 3.2;
/** The kicker shouts while celebrating. */
export const shouting = (t: number) => t > STRIKE + 0.74 && t < STRIKE + 1.6;

/** Seconds a shot takes to reach the net: longer flights take a little longer. */
const flightTime = (s: Shot) => 0.42 + Math.hypot(s.x - SPOT.x, s.y - SPOT.y) / 900;
export const hitTime = (s: Shot) => STRIKE + flightTime(s);
/** When the ball is past the keeper, all but in the net: from then on he is in front of it. */
export const crossTime = (s: Shot) => STRIKE + 0.94 * flightTime(s);

// ─── The ball ───────────────────────────────────────────────────────────────

export interface BallState {
    x: number;
    y: number;
    r: number;
    spin: number;
    opacity: number;
    /** The grass or net floor under it, for its shadow. */
    floor: number;
    /** Squashed by the boot (0 to 1), along `heading` (degrees). */
    squash: number;
    heading: number;
}

/** Up and down off the floor of the net: a drop of `height`, then bounces losing speed each time. */
const settle = (time: number, height: number) => {
    let h = Math.max(0, height);
    const fall = Math.sqrt((2 * h) / GRAVITY);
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

/** How far the net is pushed back where the ball hit it: snaps out, then springs back and settles. */
export const netBulge = (t: number, s: Shot) => {
    const since = t - hitTime(s);
    if (since <= 0 || since > 1) return 0;
    if (since < 0.05) return smooth(since / 0.05);
    const after = since - 0.05;
    return Math.max(-0.25, Math.exp(-5 * after) * Math.cos(2 * Math.PI * 1.6 * after));
};

export const ballAt = (t: number, s: Shot): BallState => {
    const flight = flightTime(s);
    const hit = STRIKE + flight;
    const cx = (SPOT.x + s.x) / 2;
    const cy = Math.min(SPOT.y, s.y) - s.lift;
    const launch = deg(Math.atan2(cy - SPOT.y, cx - SPOT.x));
    // The boot flattens it for a moment at contact, then it springs back round in flight.
    const squash = t < STRIKE ? smooth(span(t, STRIKE - 0.025, STRIKE)) : 1 - smooth(span(t, STRIKE, STRIKE + 0.07));
    const atSpot: BallState = { x: SPOT.x, y: SPOT.y, r: SPOT.r, spin: 0, opacity: 1, floor: GROUND, squash, heading: launch };
    if (t < STRIKE) return atSpot;

    if (t < hit) {
        // A curve from the spot to the net, rising by `lift`: away from the boot at twice its average
        // speed, well clear of the follow-through, slowing as it goes, still carrying into the net.
        const tau = (t - STRIKE) / flight;
        const u = 0.75 * (1 - Math.pow(1 - tau, 2.6)) + 0.25 * tau;
        const x = (1 - u) * (1 - u) * SPOT.x + 2 * u * (1 - u) * cx + u * u * s.x;
        const y = (1 - u) * (1 - u) * SPOT.y + 2 * u * (1 - u) * cy + u * u * s.y;
        const heading = deg(Math.atan2((1 - u) * (cy - SPOT.y) + u * (s.y - cy), (1 - u) * (cx - SPOT.x) + u * (s.x - cx)));
        return {
            x,
            y,
            r: lerp(SPOT.r, NET_R + 0.4, u),
            spin: -1100 * (t - STRIKE),
            opacity: 1,
            floor: lerp(GROUND, NET_FLOOR + 1, u),
            squash,
            heading,
        };
    }

    // In the net: it pushes the net back, drops to the floor and settles where it ends up.
    const inNet = t - hit;
    const floorY = NET_FLOOR - NET_R;
    const push = Math.max(0, netBulge(t, s));
    const pushed = { x: s.x - 3 * clamp01(inNet / 0.06), y: s.y + 1 };
    const dropFrom = floorY - pushed.y;
    const roll = smooth(clamp01(inNet / 0.9));
    const fade = t < CLEAR ? 1 : 1 - span(t, CLEAR, CLEAR + 0.4);
    if (t < RESPOT) {
        return {
            x: lerp(pushed.x, s.restX, roll),
            y: floorY - settle(inNet, dropFrom),
            r: NET_R * (1 - 0.14 * push),
            spin: -1100 * flight - 500 * Math.min(inNet, 0.6),
            opacity: fade,
            floor: NET_FLOOR + 1,
            squash: 0,
            heading: 0,
        };
    }

    // Back on its spot: dropped in from just above it, out of sight until then.
    const back = t - RESPOT;
    return { ...atSpot, y: SPOT.y - settle(back, 16), opacity: span(t, RESPOT, RESPOT + 0.2), squash: 0 };
};

// ─── The kicker ─────────────────────────────────────────────────────────────
// Seen side on, running in from the right and shooting left into the goal. "Near" is the side facing
// us, the left: the planting leg. "Far" is the right: the kicking leg.

/** Body lengths, in proportion for an adult about 7 heads tall: the hips stand 65.6 off the grass. */
export const THIGH = 30;
export const SHIN = 29;
/** Ankle joint to the bottom of the studs. */
const ANKLE_H = 6.6;
export const UPPER_ARM = 21;
/** Hip joints to shoulder joints. */
export const TORSO = 35;
/** The boot's toe and heel, ahead of and behind the ankle (forward is towards the goal: negative x). */
const TOE = -14.5;
const HEEL = 4.6;
/** The laces, which meet the ball, in the boot's own frame. */
const INSTEP = { x: -7, y: -0.8 };

/** Planting foot's ankle, beside the ball. */
const PLANT_X = 408;
/** Where the laces meet the ball: the back of it, at its middle. */
const CONTACT = { x: SPOT.x + SPOT.r, y: SPOT.y + 0.5 };
/** The boot's angle to the grass at contact: toe pointed down and locked. */
const STRIKE_FOOT = -40;

/**
 * Hips and shoulders swing positive forward (towards the goal); knees and elbows bend positive;
 * ankles point the toe positive.
 */
const KICKER_CHANNELS = [
    "x", // hips along the grass
    "lift", // height off the grass, for jumps and the run's moment in the air
    "lean", // torso tilt: negative leans forward
    "hip", // pelvis turned: the kicking hip pulled back (+) or driven through (-)
    "tilt", // the kicking hip raised (-)
    "chest", // shoulders turned: the near shoulder back (+) or forward (-)
    "head", // nod: positive looks down
    "nh",
    "nk",
    "na",
    "fh",
    "fk",
    "fa",
    "ns",
    "ne",
    "fs",
    "fe",
] as const;
type KickerChannel = (typeof KICKER_CHANNELS)[number];
export type KickerPose = Record<KickerChannel, number>;

/** Where the hip and shoulder joints sit: a turned pelvis or chest moves them apart along the body. */
export const kickerJoints = (p: KickerPose) => ({
    nearHip: { x: -0.5 * p.hip, y: 0 },
    farHip: { x: p.hip, y: p.tilt },
    nearShoulder: { x: 0.5 * p.chest, y: -TORSO + 3 },
    farShoulder: { x: -0.5 * p.chest, y: -TORSO + 3 },
});

/** Ankle, toe and heel of a leg posed at (hip, knee, ankle), from its hip joint. */
const legPoints = (h: number, k: number, a: number) => {
    const knee = swing(THIGH, h);
    const shin = swing(SHIN, h - k);
    const ankle = { x: knee.x + shin.x, y: knee.y + shin.y };
    const foot = h - k - a;
    const toe = turn(TOE, ANKLE_H, foot);
    const heel = turn(HEEL, ANKLE_H, foot);
    return {
        ankle,
        toe: { x: ankle.x + toe.x, y: ankle.y + toe.y },
        heel: { x: ankle.x + heel.x, y: ankle.y + heel.y },
    };
};

/** How far below its hip joint a leg reaches: the lower of its toe and heel. */
const reachOf = (h: number, k: number, a: number) => {
    const p = legPoints(h, k, a);
    return Math.max(p.toe.y, p.heel.y);
};

/** Hip and knee angles that put the ankle at (x, y) from the hip joint, the knee bending forward. */
const legTo = (x: number, y: number) => {
    const d = Math.max(Math.abs(THIGH - SHIN) + 0.01, Math.min(Math.hypot(x, y), THIGH + SHIN - 0.01));
    const line = deg(Math.atan2(-x, y));
    const atHip = deg(Math.acos((THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d)));
    const atKnee = deg(Math.acos((THIGH * THIGH + SHIN * SHIN - d * d) / (2 * THIGH * SHIN)));
    return { h: line + atHip, k: 180 - atKnee };
};

/** Where the ankle sits for a boot at `angle` to the grass whose lowest point is `raise` above it. */
const ankleOver = (x: number, angle: number, raise = 0) => {
    const toe = turn(TOE, ANKLE_H, angle);
    const heel = turn(HEEL, ANKLE_H, angle);
    return { x, y: GROUND - raise - Math.max(toe.y, heel.y) };
};

// The run: one leg through a stride, phase 0 the foot landing. `foot` is the boot's angle to the grass.
// The thigh drives through, the heel folds up behind and swings through under the hips, the shin
// reaches out, and the foot lands under the knee.
const RUN_PHASES = [0, 0.14, 0.34, 0.5, 0.66, 0.84];
const RUN_HIP = loop(RUN_PHASES, [26, 10, -24, -8, 30, 36]);
const RUN_KNEE = loop(RUN_PHASES, [16, 38, 20, 96, 108, 34]);
const RUN_FOOT = loop(RUN_PHASES, [6, 0, -58, -118, -88, 10]);
/** Each foot leaves the grass at this point of its step; the other lands half a cycle after the first. */
const TOE_OFF = 0.34;

const runLeg = (phase: number, drive: number) => {
    const u = wrap(phase);
    const h = 6 + (sample(RUN_HIP, u) - 6) * drive;
    const k = 14 + (sample(RUN_KNEE, u) - 14) * drive;
    const foot = sample(RUN_FOOT, u) * drive;
    return { h, k, a: h - k - foot };
};

/** The whole body at `phase` of a running stride (one cycle is two steps). `drive` 1 runs, less jogs. */
const runPose = (phase: number, drive: number): KickerPose => {
    const near = runLeg(phase, drive);
    const far = runLeg(phase + 0.5, drive);
    // Each arm swings with the opposite leg, elbow bent, a little more as it comes forward.
    const ns = 0.9 * (far.h - 6) - 4;
    const fs = 0.9 * (near.h - 6) - 4;
    // In the air for a moment after each push-off, until the other foot lands.
    const step = wrap(phase);
    const air =
        step > TOE_OFF && step < 0.5
            ? Math.sin((Math.PI * (step - TOE_OFF)) / (0.5 - TOE_OFF))
            : step > 0.5 + TOE_OFF
              ? Math.sin((Math.PI * (step - 0.5 - TOE_OFF)) / (0.5 - TOE_OFF))
              : 0;
    return {
        x: 0,
        lift: 2.6 * drive * air,
        lean: -12 * drive,
        hip: -0.06 * (far.h - near.h),
        tilt: 0,
        chest: -0.04 * (ns - fs),
        head: 8,
        nh: near.h,
        nk: near.k,
        na: near.a,
        fh: far.h,
        fk: far.k,
        fa: far.a,
        ns,
        ne: 82 + 0.3 * ns,
        fs,
        fe: 82 + 0.3 * fs,
    };
};

/**
 * How far the hips travel in one cycle of the stride, so the feet do not slide: while a foot bears
 * weight it moves back under the body exactly as fast as the body moves forward over it.
 */
const cycleLength = (drive: number) => {
    const N = 600;
    let sweep = 0;
    let samples = 0;
    let prev: { leg: string; x: number } | null = null;
    for (let i = 0; i <= N; i++) {
        const p = runPose(i / N, drive);
        const j = kickerJoints(p);
        const near = reachOf(p.nh, p.nk, p.na);
        const far = reachOf(p.fh, p.fk, p.fa);
        const leg = near >= far ? "near" : "far";
        const x = leg === "near" ? j.nearHip.x + legPoints(p.nh, p.nk, p.na).ankle.x : j.farHip.x + legPoints(p.fh, p.fk, p.fa).ankle.x;
        // Only while a foot is down: in the air nothing holds the body back.
        if (p.lift === 0 && prev && prev.leg === leg) {
            sweep += x - prev.x;
            samples++;
        }
        prev = { leg, x };
    }
    return (sweep / samples) * N;
};
const RUN_CYCLE = cycleLength(1);
const JOG_DRIVE = 0.72;
const JOG_CYCLE = cycleLength(JOG_DRIVE);
/** Run-up speed, units/s: about three steps a second. */
const RUN_SPEED = 1.45 * RUN_CYCLE;

/**
 * While a foot is down in the stride, keeps it where it landed, as the body carries on over it: on its
 * heel, then flat, then rolling off the toe. `phase` and `cycle` are the stride's; `weight` fades it.
 */
const pinStride = (pose: KickerPose, phase: number, drive: number, cycle: number, hipsY: number, weight = 1): KickerPose => {
    const out = { ...pose };
    const now = kickerJoints(pose);
    (["near", "far"] as const).forEach((side) => {
        const legPhase = side === "near" ? phase : phase + 0.5;
        const p = wrap(legPhase);
        const w = weight * smooth(span(p, 0, 0.03)) * (1 - smooth(span(p, TOE_OFF, TOE_OFF + 0.06)));
        if (w <= 0) return;
        // The stride as the foot landed: where it set down, from the hips then.
        const land = runPose(side === "near" ? legPhase - p : legPhase - p - 0.5, drive);
        const was = kickerJoints(land);
        const heel =
            side === "near"
                ? was.nearHip.x + legPoints(land.nh, land.nk, land.na).heel.x
                : was.farHip.x + legPoints(land.fh, land.fk, land.fa).heel.x;
        // Where the ankle sits with the foot flat there, left behind as the body has moved on.
        const flat = heel - HEEL + p * cycle;
        const foot = side === "near" ? pose.nh - pose.nk - pose.na : pose.fh - pose.fk - pose.fa;
        const pivot = foot >= 0 ? HEEL : TOE;
        const c = turn(pivot, ANKLE_H, foot);
        const joint = side === "near" ? now.nearHip : now.farHip;
        const leg = legTo(flat + pivot - c.x - joint.x, GROUND - hipsY - c.y - joint.y);
        const h = lerp(side === "near" ? pose.nh : pose.fh, leg.h, w);
        const k = lerp(side === "near" ? pose.nk : pose.fk, leg.k, w);
        if (side === "near") {
            out.nh = h;
            out.nk = k;
            out.na = h - k - foot;
        } else {
            out.fh = h;
            out.fk = k;
            out.fa = h - k - foot;
        }
    });
    return out;
};

/** Hips over the planting foot as it lands: the first pose of the kick. */
const RUN_LANDING = runPose(0, 1);
const PLANT_HIP_X = PLANT_X - legPoints(RUN_LANDING.nh, RUN_LANDING.nk, RUN_LANDING.na).ankle.x - kickerJoints(RUN_LANDING).nearHip.x;
const runX = (t: number) => PLANT_HIP_X + RUN_SPEED * (PLANT - t);
const runPhase = (t: number) => (PLANT_HIP_X - runX(t)) / RUN_CYCLE;
const runAt = (t: number): KickerPose => ({ ...runPose(runPhase(t), 1), x: runX(t) });

const STAND: KickerPose = {
    x: 0,
    lift: 0,
    lean: 0,
    hip: 0,
    tilt: 0,
    chest: 0,
    head: 0,
    nh: 4,
    nk: 6,
    na: -2,
    fh: -2,
    fk: 6,
    fa: -8,
    ns: 8,
    ne: 22,
    fs: -8,
    fe: 22,
};

interface Foot {
    /** Ankle along the grass. */
    x: number;
    /** The boot's angle to the grass: 0 flat, negative up on the toes. */
    angle?: number;
    /** Lowest point of the boot above the grass. */
    raise?: number;
}

/**
 * A key pose with its hips `up` off the grass. Feet given are solved onto the grass where they are
 * put; the rest of the legs keep their angles, and `lift` is worked out so the figure stands at `up`.
 */
const key = (t: number, x: number, up: number, pose: Partial<KickerPose>, feet: { near?: Foot; far?: Foot } = {}) => {
    const p: KickerPose = { ...STAND, ...pose, x };
    const j = kickerJoints(p);
    const hipY = GROUND - up;
    (["near", "far"] as const).forEach((side) => {
        const f = feet[side];
        if (!f) return;
        const angle = f.angle ?? 0;
        const joint = side === "near" ? j.nearHip : j.farHip;
        const ankle = ankleOver(f.x, angle, f.raise);
        const leg = legTo(ankle.x - (x + joint.x), ankle.y - (hipY + joint.y));
        if (side === "near") {
            p.nh = leg.h;
            p.nk = leg.k;
            p.na = leg.h - leg.k - angle;
        } else {
            p.fh = leg.h;
            p.fk = leg.k;
            p.fa = leg.h - leg.k - angle;
        }
    });
    p.lift = up - Math.max(j.nearHip.y + reachOf(p.nh, p.nk, p.na), j.farHip.y + reachOf(p.fh, p.fk, p.fa));
    return { t, pose: p };
};

/** The kicking foot on the ball: the ankle placed so the laces meet the back of it. */
const strikeKey = (t: number, x: number, up: number, pose: Partial<KickerPose>) => {
    const laces = turn(INSTEP.x, INSTEP.y, STRIKE_FOOT);
    const p = key(t, x, up, pose, { near: { x: PLANT_X } }).pose;
    const j = kickerJoints(p);
    const leg = legTo(CONTACT.x - laces.x - (x + j.farHip.x), CONTACT.y - laces.y - (GROUND - up + j.farHip.y));
    p.fh = leg.h;
    p.fk = leg.k;
    p.fa = leg.h - leg.k - STRIKE_FOOT;
    p.lift = up - Math.max(j.nearHip.y + reachOf(p.nh, p.nk, p.na), j.farHip.y + reachOf(p.fh, p.fk, p.fa));
    return { t, pose: p };
};

const S = STRIKE;
const plant = { near: { x: PLANT_X } };
/** Where the steps after the shot land. */
const LAND_FAR = 392;
const STEP_NEAR = 376;

/**
 * From the last strides of the run-up to the turn: plant, backswing, strike, follow-through, the
 * steps that soak up the run, and the celebration.
 */
const KICK_KEYS: Keys<KickerChannel> = [
    // The run-up's last moments, so the curves leave it at its own speed.
    ...[0.16, 0.12, 0.08, 0.04].map((b) => ({ t: PLANT - b, pose: runAt(PLANT - b) })),
    { t: PLANT, pose: runAt(PLANT) },
    // Backswing: planted beside the ball, kicking hip pulled back, heel folded up behind; the near arm
    // thrown up and out for balance, the far arm swung back, eyes on the ball.
    key(PLANT + 0.09, PLANT_HIP_X - 5, 60.5, { lean: -4, hip: 4, tilt: -1, chest: 2, head: 14, fh: -36, fk: 115, fa: 18, ns: 34, ne: 78, fs: -36, fe: 32 }, plant),
    // The thigh whips through with the knee still folded.
    key(S - 0.05, PLANT_HIP_X - 8, 61.5, { lean: -9, hip: 1, tilt: -3, chest: 0, head: 16, fh: 8, fk: 104, fa: 26, ns: 28, ne: 72, fs: -8, fe: 50 }, plant),
    // Contact: knee snapping straight over the ball, toe locked down, head over it, hips turning through.
    strikeKey(S, PLANT_HIP_X - 10.5, 62, { lean: -13, hip: -3, tilt: -4, chest: -2, head: 18, ns: 18, ne: 62, fs: 24, fe: 70 }),
    key(S + 0.05, PLANT_HIP_X - 13, 63, { lean: -8, hip: -5, tilt: -3, chest: -3, head: 10, fh: 54, fk: 12, fa: 30, ns: 2, ne: 52, fs: 40, fe: 76 }, plant),
    // Follow-through: the leg carries on up, the body rocks back to balance it and skips off the grass.
    key(S + 0.17, PLANT_HIP_X - 18, 67, { lean: 5, hip: -6, tilt: -2, chest: -4, head: 0, fh: 84, fk: 14, fa: 20, ns: -32, ne: 38, fs: 54, fe: 84 }, {
        near: { x: PLANT_X - 3, angle: -22, raise: 2.5 },
    }),
    // Lands on the kicking foot, then steps through with the other.
    key(S + 0.32, LAND_FAR + 12, 61, { lean: -4, hip: -2, chest: -2, head: 2, nh: -24, nk: 50, na: 8, ns: 14, ne: 48, fs: -14, fe: 50 }, {
        far: { x: LAND_FAR },
    }),
    key(S + 0.48, (LAND_FAR + STEP_NEAR) / 2 + 2, 62.5, { lean: -3, head: 0, ns: -10, ne: 30, fs: 15, fe: 35 }, {
        near: { x: STEP_NEAR },
        far: { x: LAND_FAR, angle: -24 },
    }),
    // Celebration: crouch, spring up with a fist punched at the sky, land, and pump it.
    key(S + 0.62, 384, 55, { lean: -14, head: 0, ns: -45, ne: 25, fs: -50, fe: 25 }, { near: { x: STEP_NEAR }, far: { x: LAND_FAR } }),
    key(S + 0.8, 382, 80, { lean: -4, head: -16, nh: 70, nk: 105, na: 12, fh: -10, fk: 70, fa: 22, ns: 165, ne: 8, fs: -16, fe: 100 }),
    key(S + 0.98, 384, 58, { lean: -8, head: -10, ns: 152, ne: 20, fs: -18, fe: 95 }, { near: { x: STEP_NEAR + 2 }, far: { x: LAND_FAR - 2 } }),
    key(S + 1.1, 384, 60, { lean: -10, head: 2, ns: 72, ne: 128, fs: -18, fe: 85 }, { near: { x: STEP_NEAR + 2 }, far: { x: LAND_FAR - 2 } }),
    key(S + 1.22, 384, 62, { lean: -6, head: -6, ns: 140, ne: 40, fs: -18, fe: 85 }, { near: { x: STEP_NEAR + 2 }, far: { x: LAND_FAR - 2 } }),
    key(S + 1.34, 384, 60, { lean: -10, head: 2, ns: 66, ne: 130, fs: -18, fe: 85 }, { near: { x: STEP_NEAR + 2 }, far: { x: LAND_FAR - 2 } }),
    key(TURN_ROUND - 0.06, 384, 64.5, {}, { near: { x: STEP_NEAR + 2 }, far: { x: LAND_FAR - 2 } }),
    key(JOG, 384, 64.5, {}, { near: { x: STEP_NEAR + 2 }, far: { x: LAND_FAR - 2 } }),
];
const KICK = curvesOf(KICK_KEYS, KICKER_CHANNELS);
const KICK_FROM = KICK_KEYS[0].t;
const AFTER_TURN = KICK_KEYS[KICK_KEYS.length - 1].pose;

/** The kicker's planting foot stays put from landing until the follow-through lifts it. */
const plantHold = (t: number) => Math.min(span(t, PLANT - 0.03, PLANT + 0.01), 1 - span(t, S + 0.08, S + 0.14));

export interface KickerFrame {
    pose: KickerPose;
    /** Hip joints above the grass, in scene y. */
    hipsY: number;
    /** 1 facing the goal, -1 turned round; in between while turning. */
    facing: number;
    /** Faded in at the start and out once off screen. */
    shown: number;
}

export const kickerAt = (t: number): KickerFrame => {
    let pose: KickerPose;
    let stride: { phase: number; drive: number; cycle: number; weight: number } | null = null;
    if (t < JOG) {
        pose = t < KICK_FROM ? runAt(t) : sampleAll(KICK, KICKER_CHANNELS, t);
        if (t < PLANT) stride = { phase: runPhase(t), drive: 1, cycle: RUN_CYCLE, weight: 1 };
    } else {
        // Eases from standing into a jog, off the way he came: the stride follows the ground covered.
        const u = span(t, JOG, GONE);
        const x = AFTER_TURN.x + 190 * Math.pow(u, 1.6);
        const phase = (x - AFTER_TURN.x) / JOG_CYCLE;
        const into = smooth(span(t, JOG, JOG + 0.25));
        pose = { ...mix(AFTER_TURN, runPose(phase, JOG_DRIVE), into, KICKER_CHANNELS), x };
        stride = { phase, drive: JOG_DRIVE, cycle: JOG_CYCLE, weight: into };
    }

    const j = kickerJoints(pose);
    const reach = Math.max(j.nearHip.y + reachOf(pose.nh, pose.nk, pose.na), j.farHip.y + reachOf(pose.fh, pose.fk, pose.fa));
    const hipsY = GROUND - reach - pose.lift;
    if (stride) pose = pinStride(pose, stride.phase, stride.drive, stride.cycle, hipsY, stride.weight);

    // Pin the planting foot beside the ball while it bears the kick.
    const hold = plantHold(t);
    if (hold > 0) {
        const ankle = ankleOver(PLANT_X, 0);
        const leg = legTo(ankle.x - (pose.x + j.nearHip.x), ankle.y - (hipsY + j.nearHip.y));
        pose = { ...pose, nh: lerp(pose.nh, leg.h, hold), nk: lerp(pose.nk, leg.k, hold), na: lerp(pose.na, leg.h - leg.k, hold) };
    }

    const facing = t < TURN_ROUND ? 1 : Math.cos(Math.PI * span(t, TURN_ROUND, JOG));
    const shown = t < GONE ? 1 - span(t, GONE - 0.3, GONE) : 0;
    return { pose, hipsY, facing, shown };
};

// ─── The goalkeeper ─────────────────────────────────────────────────────────
// Facing us from his line, so his dive sweeps across the picture: every joint turns in the picture
// plane. The poses dive to our left; a dive to the right is the same, mirrored.

export const KEEPER = { x: 190, ground: 133, scale: 0.5 };
/** His body lengths, drawn at KEEPER.scale. */
export const K_THIGH = 30;
const K_SHIN = 29;
const K_ANKLE = 6;
export const K_UPPER = 21;
const K_FORE = 17;
export const K_HIP = 6.5;
export const K_SHOULDER = { x: 12, y: -31 };
/** The torso bends sideways about the waist, the head about the neck. */
export const K_WAIST = { x: 0, y: -2 };
export const K_NECK = { x: 0, y: -37 };
const K_HEAD = { x: 0, y: -46, r: 9 };

/**
 * l / r are our left and right. Hips and shoulders swing positive outwards, away from the body
 * (shoulders through 90, arm level, to 180, straight up); knees bend the shin back inwards; elbows
 * carry on the way the shoulder turns.
 */
const KEEPER_CHANNELS = [
    "x", // pelvis across the goal
    "roll", // whole body: negative tips the head to our left
    "lift", // off the grass
    "bend", // torso bent sideways at the waist
    "head",
    "lh",
    "lk",
    "rh",
    "rk",
    "fold", // thighs foreshortened by a crouch: 1 straight
    "ls",
    "le",
    "rs",
    "re",
] as const;
type KeeperChannel = (typeof KEEPER_CHANNELS)[number];
export type KeeperPose = Record<KeeperChannel, number>;

const K_READY: KeeperPose = { x: KEEPER.x, roll: 0, lift: 0, bend: 0, head: 0, lh: 11, lk: 9, rh: 11, rk: 9, fold: 0.84, ls: 32, le: 38, rs: 32, re: 38 };
const K_STAND: KeeperPose = { ...K_READY, lh: 6, lk: 2, rh: 6, rk: 2, fold: 1, ls: 14, le: 14, rs: 14, re: 14 };

/** Points of his outline, from the pelvis, for finding the lowest; `glove` is the leading hand. */
const keeperPoints = (p: KeeperPose) => {
    const pts: { x: number; y: number; r: number }[] = [];
    const leg = (side: 1 | -1, h: number, k: number) => {
        const hip = { x: side * K_HIP, y: 0 };
        const knee = swing(K_THIGH * p.fold, side * -h);
        const shin = swing(K_SHIN, side * -(h - k));
        const kx = hip.x + knee.x;
        const ky = hip.y + knee.y;
        const ankle = { x: kx + shin.x, y: ky + shin.y };
        const sole = side * -(h - k);
        pts.push({ x: kx, y: ky, r: 4 });
        [-4.5, 4.5].forEach((dx) => {
            const c = turn(dx, K_ANKLE, sole);
            pts.push({ x: ankle.x + c.x, y: ankle.y + c.y, r: 0 });
        });
    };
    leg(-1, p.lh, p.lk);
    leg(1, p.rh, p.rk);
    pts.push({ x: -10, y: 4, r: 2 }, { x: 10, y: 4, r: 2 });
    // The upper body, bent at the waist.
    const body = (x: number, y: number) => {
        const b = turn(x - K_WAIST.x, y - K_WAIST.y, p.bend);
        return { x: K_WAIST.x + b.x, y: K_WAIST.y + b.y };
    };
    let glove = { x: 0, y: 0 };
    const arm = (side: 1 | -1, s: number, e: number) => {
        const sh = body(side * K_SHOULDER.x, K_SHOULDER.y);
        const elbow = swing(K_UPPER, side * -s + p.bend);
        const hand = swing(K_FORE + 4, side * -(s + e) + p.bend);
        const g = { x: sh.x + elbow.x + hand.x, y: sh.y + elbow.y + hand.y };
        pts.push({ x: sh.x, y: sh.y, r: 4 }, { x: sh.x + elbow.x, y: sh.y + elbow.y, r: 3 }, { ...g, r: 4.5 });
        if (side === -1) glove = g;
    };
    arm(-1, p.ls, p.le);
    arm(1, p.rs, p.re);
    const head = body(K_HEAD.x, K_HEAD.y);
    pts.push({ ...head, r: K_HEAD.r });
    // Everything turned by the roll, about the pelvis.
    const rolled = pts.map((q) => ({ ...turn(q.x, q.y, p.roll), r: q.r }));
    return { lowest: Math.max(...rolled.map((q) => q.y + q.r)), glove: turn(glove.x, glove.y, p.roll) };
};

/** Stretched out at full length, by how high the dive goes. */
const STRETCH: Record<"high" | "mid" | "low", Partial<KeeperPose>> = {
    high: { roll: -56, bend: -6, head: -10, lh: 4, lk: 0, rh: -8, rk: 22, fold: 1, ls: 168, le: 6, rs: 150, re: 22 },
    mid: { roll: -76, bend: -4, head: -6, lh: 4, lk: 0, rh: -4, rk: 24, fold: 1, ls: 174, le: 4, rs: 160, re: 16 },
    low: { roll: -84, bend: -2, head: -4, lh: 6, lk: 2, rh: 2, rk: 28, fold: 1, ls: 176, le: 4, rs: 166, re: 12 },
};

/** The ready stance repeats from his return to his line until the next kick, bouncing on his toes. */
const K_SET = PLANT - 0.07;
const K_BACK = 5.7;
const K_UP = 4.2;
const K_UPRIGHT = 4.8;
const READY_SPAN = TURN - K_BACK + K_SET;

export interface KeeperPlan {
    curves: Record<KeeperChannel, Curve>;
    /** 1 drawn as posed (diving to our left), -1 mirrored. */
    mirror: number;
    dir: number;
}

/** How far he gets across and off the grass when he is not going for the ball itself. */
const DIVE_SPAN: Record<"high" | "mid" | "low", { across: number; lift: number }> = {
    high: { across: 30, lift: 40 },
    mid: { across: 34, lift: 14 },
    low: { across: 30, lift: 0 },
};

/** His whole turn for one shot: set, dive (just short, or beaten), lie on the grass, get up, walk back. */
export const keeperPlan = (shot: Shot): KeeperPlan => {
    const { dive: dir, height, reach: goesForIt } = shot.keeper;
    const mirror = -dir;
    const s = KEEPER.scale;
    const cross = crossTime(shot);
    const ball = ballAt(cross, shot);
    // Going for the ball, he reacts to the strike and is at full stretch as it goes past. Beaten by
    // where it goes, or sent the wrong way, he has guessed and gone early.
    const go = goesForIt ? STRIKE + 0.06 : STRIKE - 0.03;
    const stretchAt = goesForIt ? cross + 0.03 : STRIKE + 0.34;
    const landAt = stretchAt + (height === "low" ? 0.12 : 0.2);
    const stretch: KeeperPose = { ...K_STAND, ...STRETCH[height] };

    if (!goesForIt) {
        stretch.x = KEEPER.x + dir * DIVE_SPAN[height].across;
        stretch.lift = DIVE_SPAN[height].lift;
    } else {
        // Gloves at full stretch a hand's width short of where the ball goes past him.
        const body = { x: KEEPER.x, y: KEEPER.ground - 32 };
        const gap = Math.hypot(body.x - ball.x, body.y - ball.y) || 1;
        const reach = ball.r + 11;
        const target = { x: ball.x + ((body.x - ball.x) / gap) * reach, y: ball.y + ((body.y - ball.y) / gap) * reach };
        const { glove, lowest } = keeperPoints(stretch);
        const pelvis = { x: target.x - mirror * s * glove.x, y: target.y - s * glove.y };
        stretch.x = Math.max(KEEPER.x - 70, Math.min(KEEPER.x + 70, pelvis.x));
        stretch.lift = Math.max(0, (KEEPER.ground - s * lowest - pelvis.y) / s);
    }

    const landX = stretch.x + dir * 6;
    const lying: KeeperPose = { ...stretch, x: landX, roll: -90, lift: 0, bend: -2, head: -4, lh: 4, lk: 0, rh: 6, rk: 30, ls: 172, le: 8, rs: 150, re: 28 };
    const keys: Keys<KeeperChannel> = [
        { t: 0, pose: K_READY },
        { t: K_SET, pose: K_READY },
        // Split step as the kicker plants: a little hop, landing set and low.
        { t: K_SET + 0.08, pose: { ...K_READY, lift: 5, lh: 7, rh: 7, fold: 0.95 } },
        { t: go - 0.1, pose: { ...K_READY, fold: 0.74, lh: 14, lk: 11, rh: 14, rk: 11, ls: 40, le: 30, rs: 40, re: 30 } },
        // Steps out the way he dives, drops his weight onto that leg, and goes.
        {
            t: go,
            pose: { ...K_READY, x: KEEPER.x + dir * 3, roll: -10, fold: 0.8, lh: 26, lk: 18, rh: 8, rk: 4, ls: 90, le: 30, rs: 70, re: 40 },
        },
        {
            t: go + 0.1,
            pose: { ...K_STAND, x: lerp(KEEPER.x, stretch.x, 0.3), roll: -30, lift: stretch.lift * 0.45, lh: 14, lk: 4, rh: -4, rk: 40, ls: 140, le: 15, rs: 120, re: 30 },
        },
        { t: stretchAt, pose: stretch },
        { t: landAt, pose: lying },
        { t: landAt + 0.3, pose: { ...lying, roll: -92, ls: 165, le: 15, rs: 166, re: 22, rk: 40 } },
        // Lifts his head to see it in the net, then lets it drop.
        { t: Math.max(landAt + 0.6, 2.7), pose: { ...lying, roll: -92, head: 14, ls: 165, le: 15, rs: 160, re: 28, rk: 40 } },
        { t: 3.4, pose: { ...lying, roll: -92, head: 0, ls: 160, le: 20, rs: 168, re: 24, rk: 40 } },
        { t: K_UP, pose: { ...lying, roll: -92, head: 0, ls: 160, le: 20, rs: 168, re: 24, rk: 40 } },
        // Pushes up off the grass onto his feet.
        {
            t: K_UP + 0.22,
            pose: { ...K_STAND, x: landX - dir * 2, roll: -55, bend: 10, fold: 0.7, lh: 10, lk: 40, rh: 10, rk: 40, ls: 60, le: 30, rs: 40, re: 20 },
        },
        { t: K_UP + 0.42, pose: { ...K_STAND, x: landX - dir * 4, roll: -15, fold: 0.75, lh: 12, lk: 15, rh: 12, rk: 15, ls: 25, le: 20, rs: 25, re: 20 } },
        { t: K_UPRIGHT, pose: { ...K_STAND, x: landX - dir * 5 } },
        // Shuffles back to the middle of his goal.
        { t: K_BACK, pose: K_READY },
        { t: TURN, pose: K_READY },
    ];
    return { curves: curvesOf(keys, KEEPER_CHANNELS), mirror, dir };
};

export interface KeeperFrame {
    pose: KeeperPose;
    /** Pelvis in the scene. */
    x: number;
    y: number;
    mirror: number;
}

export const keeperAt = (t: number, plan: KeeperPlan): KeeperFrame => {
    const pose = sampleAll(plan.curves, KEEPER_CHANNELS, t);
    // Light on his toes while he waits: bounces that start and finish still, across the turn's end.
    const waiting = t >= K_BACK ? t - K_BACK : t <= K_SET ? t + TURN - K_BACK : -1;
    if (waiting >= 0) pose.lift += 1.4 * Math.sin((Math.PI * 3 * waiting) / READY_SPAN) ** 2;
    // Side steps on the way back: feet apart, together, apart.
    if (t > K_UPRIGHT && t < K_BACK) {
        const apart = Math.sin(Math.PI * 3 * span(t, K_UPRIGHT, K_BACK)) ** 2;
        pose.lh += 9 * apart;
        pose.rh += 9 * apart;
        pose.lift += 1.2 * apart;
    }
    const { lowest } = keeperPoints(pose);
    const s = KEEPER.scale;
    return { pose, x: pose.x, y: KEEPER.ground - s * lowest - s * pose.lift, mirror: plan.mirror };
};
