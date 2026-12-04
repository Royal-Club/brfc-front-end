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
import { StadiumArt } from "./MatchdayShot";
import type { Kicker } from "./MatchdayShot";
// Styles: theme/matchdayCard.css, loaded once in index.tsx.

// The pages build the kicking order from their squad lists.
export { kickersFrom } from "./MatchdayShot";
export type { Kicker } from "./MatchdayShot";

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
    /** Confirmed players in the order they said yes (kickersFrom): they take turns scoring in the header art. */
    kickers?: Kicker[];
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
    kickers,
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
                    <StadiumArt kickers={kickers} />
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
