import React from "react";
import useCountdown from "../../hooks/useCountdown";
import { club } from "../../theme/clubTheme";

/*
 * Navy/gold building blocks shared by the dashboard and the tournament pages. Styles live in
 * theme/clubUI.css, which App loads once.
 */

// ─── Status pill ────────────────────────────────────────────────────────────

const STATUS_STYLE: Record<string, { color: string; label: string; live?: boolean }> = {
    UPCOMING: { color: club.gold, label: "Upcoming" },
    ONGOING: { color: "#43C46F", label: "Live", live: true },
    ACTIVE: { color: "#43C46F", label: "Live", live: true },
    CONCLUDED: { color: "#8792A8", label: "Concluded" },
    COMPLETED: { color: "#8792A8", label: "Concluded" },
    INACTIVE: { color: "#8792A8", label: "Inactive" },
};

export const getStatusStyle = (status?: string | null) => {
    const key = (status || "").toUpperCase();
    return STATUS_STYLE[key] ?? { color: "#8792A8", label: status ? key.toLowerCase() : "Unknown" };
};

export const StatusPill: React.FC<{ status?: string | null; style?: React.CSSProperties }> = ({
    status,
    style,
}) => {
    const s = getStatusStyle(status);
    return (
        <span
            className={`club-status${s.live ? " club-status--live" : ""}`}
            style={{
                color: s.color,
                background: `${s.color}1F`,
                border: `1px solid ${s.color}59`,
                ...style,
            }}
        >
            <span className="club-status__dot" />
            {s.label}
        </span>
    );
};

// ─── Hero stat chip ─────────────────────────────────────────────────────────

export interface HeroStatProps {
    label: string;
    value: React.ReactNode;
    color?: string;
    active?: boolean;
    onClick?: () => void;
    title?: string;
}

export const HeroStat: React.FC<HeroStatProps> = ({ label, value, color, active, onClick, title }) => {
    const className = `club-stat${active ? " club-stat--active" : ""}`;
    const style = color ? ({ "--club-stat-color": color } as React.CSSProperties) : undefined;
    const content = (
        <>
            <span className="club-stat__value">{value}</span>
            <span className="club-stat__label">
                {color && <span className="club-stat__dot" />}
                {label}
            </span>
        </>
    );
    return onClick ? (
        <button type="button" className={className} style={style} onClick={onClick} title={title} aria-pressed={active}>
            {content}
        </button>
    ) : (
        <div className={className} style={style} title={title}>
            {content}
        </div>
    );
};

// ─── Hero header ────────────────────────────────────────────────────────────

export interface HeroMetaItem {
    icon?: React.ReactNode;
    text: React.ReactNode;
}

export interface PageHeroProps {
    icon?: React.ReactNode;
    kicker?: React.ReactNode;
    title: React.ReactNode;
    /** Rendered inline after the title (status pill, badges). */
    titleExtra?: React.ReactNode;
    subtitle?: React.ReactNode;
    meta?: HeroMetaItem[];
    /** Right-hand column of the top row (countdown, primary CTA). */
    aside?: React.ReactNode;
    stats?: React.ReactNode;
    /** Bottom bar, left side (filters, search). */
    toolbar?: React.ReactNode;
    /** Bottom bar, right side (buttons). */
    actions?: React.ReactNode;
    className?: string;
    style?: React.CSSProperties;
}

export const PageHero: React.FC<PageHeroProps> = ({
    icon,
    kicker,
    title,
    titleExtra,
    subtitle,
    meta,
    aside,
    stats,
    toolbar,
    actions,
    className,
    style,
}) => (
    <section className={`club-hero club-rise${className ? ` ${className}` : ""}`} style={style}>
        <div className="club-hero__top">
            <div className="club-hero__identity">
                {icon && <div className="club-hero__badge">{icon}</div>}
                <div style={{ minWidth: 0 }}>
                    {kicker && <div className="club-hero__kicker">{kicker}</div>}
                    <h1 className="club-hero__title">
                        <span style={{ minWidth: 0 }}>{title}</span>
                        {titleExtra}
                    </h1>
                    {subtitle && <div className="club-hero__subtitle">{subtitle}</div>}
                    {meta && meta.length > 0 && (
                        <div className="club-hero__meta">
                            {meta.map((m, i) => (
                                <span key={i} className="club-hero__meta-item">
                                    {m.icon}
                                    {m.text}
                                </span>
                            ))}
                        </div>
                    )}
                </div>
            </div>
            {aside && <div className="club-hero__aside">{aside}</div>}
        </div>
        {stats && <div className="club-hero__stats">{stats}</div>}
        {(toolbar || actions) && (
            <div className="club-hero__toolbar">
                <div className="club-hero__actions">{toolbar}</div>
                <div className="club-hero__actions">{actions}</div>
            </div>
        )}
    </section>
);

// ─── Live countdown ─────────────────────────────────────────────────────────

const pad = (n: number) => String(n).padStart(2, "0");

export interface LiveCountdownProps {
    /** Epoch milliseconds of kick-off. */
    target: number | null | undefined;
    compact?: boolean;
    /** Shown in place of the tiles once the target has passed. */
    passedContent?: React.ReactNode;
}

export const LiveCountdown: React.FC<LiveCountdownProps> = ({ target, compact, passedContent = null }) => {
    const c = useCountdown(target);
    if (!c) return null;
    if (c.passed) return <>{passedContent}</>;

    const units = [
        { label: c.days === 1 ? "Day" : "Days", value: c.days },
        { label: "Hrs", value: c.hours },
        { label: "Min", value: c.minutes },
        { label: "Sec", value: c.seconds },
    ];

    return (
        <div
            className={`club-countdown${compact ? " club-countdown--compact" : ""}`}
            role="timer"
            aria-label={`${c.days} days ${c.hours} hours ${c.minutes} minutes to kick-off`}
        >
            {units.map((u) => (
                <div key={u.label} className="club-countdown__unit">
                    <span
                        // Re-keying on the value restarts the tick animation for the unit that changed.
                        key={u.value}
                        className="club-countdown__value club-countdown__value--tick"
                    >
                        {u.label.startsWith("Day") ? u.value : pad(u.value)}
                    </span>
                    <span className="club-countdown__label">{u.label}</span>
                </div>
            ))}
        </div>
    );
};

// ─── Section header ─────────────────────────────────────────────────────────

export const SectionHeader: React.FC<{
    icon: React.ReactNode;
    label: string;
    color?: string;
    extra?: React.ReactNode;
}> = ({ icon, label, color, extra }) => (
    <div className="club-section-head">
        <div className="club-section-head__label" style={{ color }}>
            <span className="club-section-head__bar" />
            <span className="club-section-head__icon">{icon}</span>
            {label}
        </div>
        {extra}
    </div>
);
