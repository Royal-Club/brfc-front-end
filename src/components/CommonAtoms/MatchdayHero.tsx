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
    /** Links along the top of the card: the way back, and other pages about the matchday. */
    nav?: React.ReactNode;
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
    nav,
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

            {nav && <nav className="mdc-nav">{nav}</nav>}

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

/** A football shirt. On the pitch each one is a player; on a tile, the colour of its group. */
const Shirt: React.FC<{ className?: string }> = ({ className }) => (
    <svg viewBox="0 0 32 32" className={className} aria-hidden focusable="false">
        <path d="M11.5 3 6 5 1.5 10.5l4.2 4.6L8.5 13v15.5h15V13l2.8 2.1 4.2-4.6L26 5l-5.5-2c-.9 2.6-2.6 4-4.5 4s-3.6-1.4-4.5-4Z" />
    </svg>
);

/** The most shirts laid out on the pitch; past it the rest are counted. */
const SHIRT_LIMIT = 48;

type ShirtState = "in" | "pending" | "out";

/**
 * The squad's shirts in reply order: those in (numbered in the order they said yes), those still to
 * answer, then those not joining. The squad is everyone, so a reply missing from the counts is still
 * to come.
 */
export const squadShirts = (confirmed: number, pending: number, notJoining: number, total: number): ShirtState[] => {
    const squad = Math.max(total, confirmed + pending + notJoining);
    const waiting = Math.max(0, squad - confirmed - notJoining);
    return [
        ...Array<ShirtState>(confirmed).fill("in"),
        ...Array<ShirtState>(waiting).fill("pending"),
        ...Array<ShirtState>(notJoining).fill("out"),
    ];
};

/** Shirts a row when a row takes at most `cap`: the rows as even as they can be, no shirt left alone. */
export const shirtsPerRow = (count: number, cap: number) => (count <= 0 ? 1 : Math.ceil(count / Math.ceil(count / cap)));

/** The most shirts a row, by how wide the panel is; the stylesheet picks one with its container queries. */
const ROW_CAPS = { s: 8, m: 11, l: 16, xl: 22 };

/**
 * The squad as a team sheet: the count of players in on a scoreboard, every player a shirt on the
 * pitch (green once in, numbered in the order they said yes; dashed while waiting; faded when out),
 * and a tile per group that opens who is in it: stacked beside the pitch where there is room, in a
 * row under it where there is not.
 */
export const SquadPanel: React.FC<{
    confirmed: number;
    pending: number;
    notJoining: number;
    total: number;
    onOpen: (key: SquadStatusKey) => void;
    /** The players in, in the order they said yes: the names on their shirts, on hover. */
    names?: string[];
}> = ({ confirmed, pending, notJoining, total, onOpen, names = [] }) => {
    const pct = total > 0 ? Math.round(Math.max(0, Math.min(100, (confirmed / total) * 100))) : 0;
    const note =
        pending > 0
            ? `Waiting on ${pending} ${pending === 1 ? "reply" : "replies"}`
            : total > 0 && confirmed >= total
                ? "The whole squad is in"
                : "Everyone has replied";
    const values: Record<SquadStatusKey, number> = { confirmed, pending, "not-joining": notJoining };
    const shirts = squadShirts(confirmed, pending, notJoining, total);
    const shown = shirts.slice(0, SHIRT_LIMIT);
    const laidOut = shown.length + (shirts.length > shown.length ? 1 : 0);
    const rows = Object.fromEntries(
        Object.entries(ROW_CAPS).map(([size, cap]) => [`--row-${size}`, shirtsPerRow(laidOut, cap)]),
    ) as React.CSSProperties;

    return (
        <section className="mdc-panel mdc-squad" aria-label="Squad replies">
            <PanelTab icon={<TeamOutlined />}>Squad</PanelTab>

            <div className="mdc-squad__board">
                <div className="mdc-score">
                    <span className="mdc-score__line">
                        <span className="mdc-score__in">{confirmed}</span>
                        <span className="mdc-score__of">/{total}</span>
                    </span>
                    <span className="mdc-score__label">
                        {total === 1 ? "Player" : "Players"} in · {pct}%
                    </span>
                    <span className="mdc-squad__note">{note}</span>
                </div>

                <div
                    className="mdc-pitch"
                    role="progressbar"
                    aria-label="Share of the squad confirmed"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={pct}
                    aria-valuetext={`${confirmed} of ${total} ${total === 1 ? "player" : "players"} confirmed`}
                >
                    <span className="mdc-pitch__box mdc-pitch__box--l" aria-hidden />
                    <span className="mdc-pitch__box mdc-pitch__box--r" aria-hidden />
                    <ol className="mdc-shirts" style={rows} aria-hidden>
                        {shown.map((state, i) => (
                            <li
                                key={i}
                                className={`mdc-shirt mdc-shirt--${state}`}
                                style={{ "--i": i } as React.CSSProperties}
                                title={state === "in" ? `${i + 1}. ${names[i] ?? "In"}` : state === "pending" ? "No reply yet" : "Not joining"}
                            >
                                <Shirt className="mdc-shirt__kit" />
                                {state === "in" && <span className="mdc-shirt__num">{i + 1}</span>}
                            </li>
                        ))}
                        {shirts.length > shown.length && <li className="mdc-shirt mdc-shirt--more">+{shirts.length - shown.length}</li>}
                    </ol>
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
                                <Shirt className="mdc-tile__icon" />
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
    /** Beside the question, e.g. a link to the match's page. */
    footer?: React.ReactNode;
    /** The match's server date: the panel becomes its ticket, the date on the stub. */
    when?: string | null;
}> = ({ answer, dayPhrase, choices, busy, closedReason, outText, children, footer, when }) => {
    const closed = Boolean(closedReason);
    const day = getMatchDateParts(when);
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

    const call = (
        <>
            <PanelTab icon={<TeamOutlined />}>Your call</PanelTab>
            {/* The answer stamped on the ticket. */}
            {answer === true && (
                <span className="mdc-stamp mdc-stamp--in" aria-hidden>
                    I'm in
                </span>
            )}
            {answer === false && (
                <span className="mdc-stamp mdc-stamp--out" aria-hidden>
                    Out
                </span>
            )}

            <div className="mdc-call__head">
                <div className="mdc-call__ask">
                    <h3 className="mdc-call__q">{closed ? "Replies are closed" : `Are you playing ${dayPhrase}?`}</h3>
                    <div className={`mdc-call__state mdc-call__state--${state.tone}`} role="status">
                        {state.icon}
                        <span>{state.text}</span>
                    </div>
                </div>
                {footer}
            </div>

            <div className="mdc-choice" role="group" aria-label="Your answer">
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
        </>
    );

    if (!day) {
        return (
            <section className="mdc-panel mdc-call" aria-label="Your reply">
                {call}
            </section>
        );
    }

    // A match ticket: the stub with the date, torn along the perforation, the call beside it.
    return (
        <section className="mdc-panel mdc-call mdc-ticket" aria-label="Your reply">
            <div className="mdc-ticket__stub" aria-hidden>
                <span className="mdc-ticket__admit">Admit one</span>
                <span className="mdc-ticket__wk">{day.weekday}</span>
                <span className="mdc-ticket__day">{day.day}</span>
                <span className="mdc-ticket__mon">{day.month}</span>
                <span className="mdc-ticket__code" />
            </div>
            <div className="mdc-ticket__main">{call}</div>
        </section>
    );
};
