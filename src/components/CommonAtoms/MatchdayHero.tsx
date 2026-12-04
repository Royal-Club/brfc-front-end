import React from "react";
import {
    ArrowRightOutlined,
    CheckCircleFilled,
    CheckOutlined,
    ClockCircleOutlined,
    CloseCircleFilled,
    CloseOutlined,
    EnvironmentOutlined,
    FieldTimeOutlined,
    LoadingOutlined,
    LockOutlined,
    TeamOutlined,
} from "@ant-design/icons";
import { LiveCountdown } from "./ClubUI";
import { getMatchDateParts, formatDayPhrase, serverTime } from "../../utils/matchTime";
// Styles: theme/matchdayCard.css, loaded once in index.tsx.

// ─── Stadium art ────────────────────────────────────────────────────────────
// An original drawing (goal, net, ball, six-yard box) that sits behind the header. Decorative only.

const BALL = { x: 432, y: 110, r: 36 };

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

export const StadiumArt: React.FC = () => (
    <svg viewBox="0 0 520 160" preserveAspectRatio="xMidYMax meet" aria-hidden focusable="false">
        <defs>
            <pattern id="mdc-net" width="8" height="8" patternUnits="userSpaceOnUse">
                <path d="M8 0H0V8" fill="none" stroke="rgba(255,255,255,0.34)" strokeWidth="0.7" />
            </pattern>
            <radialGradient id="mdc-ball-shade" cx="36%" cy="30%" r="75%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="55%" stopColor="#E3E8EF" />
                <stop offset="100%" stopColor="#7D889A" />
            </radialGradient>
            <radialGradient id="mdc-pool" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="rgba(210,255,215,0.28)" />
                <stop offset="100%" stopColor="rgba(210,255,215,0)" />
            </radialGradient>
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
        </defs>

        {/* Floodlight pool on the grass */}
        <ellipse cx="230" cy="140" rx="240" ry="24" fill="url(#mdc-pool)" />

        {/* Goal line and six-yard box, receding */}
        <g stroke="rgba(255,255,255,0.3)" strokeWidth="1.4" fill="none">
            <path d="M0 132 H520" />
            <path d="M46 132 L22 160 M334 132 L358 160" />
        </g>

        {/* Goal: net, back frame, struts, then the posts on top */}
        <rect x="70" y="48" width="240" height="84" fill="url(#mdc-net)" />
        <g stroke="rgba(255,255,255,0.42)" strokeWidth="1.2" fill="none">
            <path d="M94 58 H286 V124 M94 58 V124" />
            <path d="M70 48 L94 58 M310 48 L286 58 M70 132 L94 124 M310 132 L286 124" />
        </g>
        <path
            d="M70 132 V48 H310 V132"
            stroke="#FFFFFF"
            strokeWidth="5"
            strokeLinejoin="round"
            fill="none"
            filter="url(#mdc-glow)"
        />

        {/* Ball, with its shadow */}
        <ellipse cx={BALL.x} cy={BALL.y + BALL.r + 6} rx="30" ry="5" fill="rgba(0,0,0,0.55)" filter="url(#mdc-blur)" />
        <circle cx={BALL.x} cy={BALL.y} r={BALL.r} fill="url(#mdc-ball-shade)" />
        <g clipPath="url(#mdc-ball-clip)">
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
            {/* Floodlight highlight */}
            <ellipse cx={BALL.x - 12} cy={BALL.y - 15} rx="11" ry="7" fill="rgba(255,255,255,0.55)" filter="url(#mdc-blur)" />
        </g>
    </svg>
);

// ─── Hero ───────────────────────────────────────────────────────────────────

export interface MatchdayHeroProps {
    /** Server date (UTC, no offset). */
    tournamentDate?: string | null;
    title?: React.ReactNode;
    venue?: string | null;
    /** UPCOMING / ONGOING / CONCLUDED, when known. */
    status?: string | null;
    /** Badge text while the match is still to come. */
    upcomingLabel?: string;
    /** Extra chips beside the badge, e.g. a lock notice. */
    flags?: React.ReactNode;
    /** Buttons under the countdown. */
    actions?: React.ReactNode;
    /** Squad and reply panels. */
    children?: React.ReactNode;
    /** Drop the second column when there is only one panel. */
    singleColumn?: boolean;
}

export const MatchdayHero: React.FC<MatchdayHeroProps> = ({
    tournamentDate,
    title,
    venue,
    status,
    upcomingLabel = "Next matchday",
    flags,
    actions,
    children,
    singleColumn,
}) => {
    const when = getMatchDateParts(tournamentDate);
    const kickoffAt = serverTime(tournamentDate);
    const kickoffPassed = Number.isFinite(kickoffAt) && kickoffAt <= Date.now();
    const dayPhrase = formatDayPhrase(tournamentDate);

    const badge =
        status === "ONGOING"
            ? { text: "Live now", tone: "live" }
            : status === "CONCLUDED"
                ? { text: "Full time", tone: "muted" }
                : kickoffPassed
                    ? { text: "Kicked off", tone: "muted" }
                    : { text: upcomingLabel, tone: "" };

    const kickoffText =
        dayPhrase === "today" || dayPhrase === "tomorrow"
            ? `${dayPhrase === "today" ? "Today" : "Tomorrow"}, kick-off ${when?.time}`
            : `Kick-off ${when?.time}`;

    const startedAt = (
        <span className="mdc-kickoff__done">
            <ClockCircleOutlined />
            {when?.time ?? "Under way"}
        </span>
    );

    return (
        <div className="mdc">
            <div className="mdc-stage" aria-hidden>
                <div className="mdc-stage__crowd" />
                <div className="mdc-stage__pitch" />
            </div>

            <div className="mdc-head">
                {when && (
                    <div className="mdc-date" aria-hidden>
                        <span className="mdc-date__wk">{when.weekday}</span>
                        <span className="mdc-date__day">{when.day}</span>
                        <span className="mdc-date__mon">{when.month}</span>
                    </div>
                )}

                <div className="mdc-head__main">
                    <div className="mdc-badges">
                        <span className={`mdc-badge${badge.tone ? ` mdc-badge--${badge.tone}` : ""}`}>{badge.text}</span>
                        {flags}
                    </div>
                    <h2 className="mdc-title">{title}</h2>
                    <div className="mdc-meta">
                        {when && (
                            <span className="mdc-meta__item">
                                <ClockCircleOutlined />
                                {kickoffText}
                            </span>
                        )}
                        {venue && (
                            <span className="mdc-meta__item">
                                <EnvironmentOutlined />
                                {venue}
                            </span>
                        )}
                    </div>
                </div>

                {/* Takes only the room the title leaves, so the goal never sits behind the text. */}
                <div className="mdc-head__art" aria-hidden>
                    <StadiumArt />
                </div>

                <div className="mdc-side">
                    {Number.isFinite(kickoffAt) && (
                        <div className="mdc-kickoff">
                            <span className="mdc-kickoff__label">
                                <FieldTimeOutlined />
                                {kickoffPassed ? "Kicked off" : "Kick-off in"}
                            </span>
                            {kickoffPassed ? startedAt : <LiveCountdown target={kickoffAt} passedContent={startedAt} />}
                        </div>
                    )}
                    {actions && <div className="mdc-actions">{actions}</div>}
                </div>
            </div>

            <div className={`mdc-body${singleColumn ? " mdc-body--single" : ""}`}>{children}</div>
        </div>
    );
};

// ─── Panel tab ──────────────────────────────────────────────────────────────

/** Gold tab tucked into a panel's top-left corner. */
const PanelTab: React.FC<{ icon: React.ReactNode; children: React.ReactNode }> = ({ icon, children }) => (
    <div className="mdc-tabrow">
        <span className="mdc-tab">
            {icon}
            <span>{children}</span>
        </span>
        <span className="mdc-tab__stripes" aria-hidden />
    </div>
);

// ─── Squad panel ────────────────────────────────────────────────────────────

export type SquadStatusKey = "confirmed" | "pending" | "not-joining";

export const SQUAD_STATS: { key: SquadStatusKey; label: string; color: string; icon: React.ReactNode }[] = [
    { key: "confirmed", label: "Confirmed", color: "#43C46F", icon: <CheckOutlined /> },
    { key: "pending", label: "Pending", color: "#F5B841", icon: <ClockCircleOutlined /> },
    { key: "not-joining", label: "Not joining", color: "#FF6B6B", icon: <CloseOutlined /> },
];

export const SquadPanel: React.FC<{
    confirmed: number;
    pending: number;
    notJoining: number;
    total: number;
    onOpen: (key: SquadStatusKey) => void;
}> = ({ confirmed, pending, notJoining, total, onOpen }) => {
    const pct = total > 0 ? Math.round(Math.max(0, Math.min(100, (confirmed / total) * 100))) : 0;
    const note =
        pending > 0
            ? `Waiting on ${pending} ${pending === 1 ? "reply" : "replies"}`
            : total > 0 && confirmed >= total
                ? "The whole squad is in"
                : "Everyone has replied";
    const values: Record<SquadStatusKey, number> = { confirmed, pending, "not-joining": notJoining };

    return (
        <section className="mdc-panel mdc-squad" aria-label="Squad replies">
            <PanelTab icon={<TeamOutlined />}>Squad</PanelTab>

            <div className="mdc-squad__summary">
                <div className="mdc-squad__headline">
                    <div className="mdc-squad__line">
                        <span className="mdc-squad__count">{confirmed}</span>
                        <span className="mdc-squad__of">
                            of {total} {total === 1 ? "player" : "players"} confirmed
                        </span>
                    </div>
                    <div className="mdc-squad__note">{note}</div>
                </div>

                <div
                    className="mdc-meter"
                    role="progressbar"
                    aria-label="Share of the squad confirmed"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={pct}
                >
                    <div className="mdc-meter__track">
                        <div className="mdc-meter__fill" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="mdc-meter__badge">
                        <span>{pct}% in</span>
                    </span>
                </div>
            </div>

            <div className="mdc-tiles">
                {SQUAD_STATS.map((s) => (
                    <button
                        key={s.key}
                        type="button"
                        className={`mdc-tile mdc-tile--${s.key}`}
                        style={
                            {
                                "--c": s.color,
                                "--c-bg": `${s.color}1F`,
                                "--c-bd": `${s.color}8C`,
                                "--c-glow": `${s.color}4D`,
                            } as React.CSSProperties
                        }
                        onClick={() => onOpen(s.key)}
                        aria-label={`${values[s.key]} ${s.label.toLowerCase()}. See who`}
                    >
                        <span className="mdc-tile__inner">
                            <span className="mdc-tile__icon" aria-hidden>
                                {s.icon}
                            </span>
                            <span className="mdc-tile__num">{values[s.key]}</span>
                            <span className="mdc-tile__text">
                                <span className="mdc-tile__label">{s.label}</span>
                                <span className="mdc-tile__hint">
                                    See who <ArrowRightOutlined />
                                </span>
                            </span>
                        </span>
                    </button>
                ))}
            </div>
        </section>
    );
};

// ─── Your call ──────────────────────────────────────────────────────────────

export interface ReplyChoice {
    key: string;
    label: string;
    icon: React.ReactNode;
    color: string;
    active: boolean;
    /** Shows a spinner in place of the icon while this answer saves. */
    saving?: boolean;
    onSelect: () => void;
}

export const ReplyPanel: React.FC<{
    /** The member's current answer: true in, false out, null or undefined for none yet. */
    answer?: boolean | null;
    /** From formatDayPhrase: "today", "tomorrow" or "on Tue, 08 Dec". */
    dayPhrase: string;
    choices: ReplyChoice[];
    /** Holds the buttons while a save is in flight. */
    busy?: boolean;
    /** Why replies are closed. While set, the buttons are locked. */
    closedReason?: string;
    /** Replaces the usual "You're out" line, e.g. when the lock answered for them. */
    outText?: string;
    /** Shown under the answers, e.g. a note field. */
    children?: React.ReactNode;
    /** Pinned to the bottom of the panel. */
    footer?: React.ReactNode;
}> = ({ answer, dayPhrase, choices, busy, closedReason, outText, children, footer }) => {
    const closed = Boolean(closedReason);
    const state =
        answer === true
            ? { tone: "in", icon: <CheckCircleFilled />, text: "You're in. See you on the pitch!" }
            : answer === false
                ? { tone: "out", icon: <CloseCircleFilled />, text: outText ?? "You're out. Thanks for letting us know." }
                : {
                    tone: "none",
                    icon: <ClockCircleOutlined />,
                    text: closed ? "No answer given." : "No answer yet. Let the squad know.",
                };

    return (
        <section className="mdc-panel mdc-call" aria-label="Your reply">
            <PanelTab icon={<TeamOutlined />}>Your call</PanelTab>

            <div className="mdc-call__head">
                <h3 className="mdc-call__q">{closed ? "Replies are closed" : `Are you playing ${dayPhrase}?`}</h3>
                <div className={`mdc-call__state mdc-call__state--${state.tone}`} role="status">
                    {state.icon}
                    <span>{state.text}</span>
                </div>
            </div>

            <div
                className="mdc-choice"
                role="group"
                aria-label="Your answer"
                style={{ "--n": choices.length } as React.CSSProperties}
            >
                {choices.map((c) => (
                    <button
                        key={c.key}
                        type="button"
                        className={`mdc-choice__btn${c.active ? " is-active" : ""}`}
                        style={{ "--c": c.color, "--c-glow": `${c.color}66` } as React.CSSProperties}
                        aria-pressed={c.active}
                        disabled={busy || closed}
                        onClick={c.onSelect}
                    >
                        {c.saving ? <LoadingOutlined /> : c.icon}
                        {c.label}
                    </button>
                ))}
            </div>

            {children}

            {closedReason && (
                <div className="mdc-call__locked">
                    <LockOutlined />
                    <span>{closedReason}</span>
                </div>
            )}

            {footer}
        </section>
    );
};
