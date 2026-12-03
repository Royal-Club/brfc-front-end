import React from "react";
import { StadiumArt } from "../../CommonAtoms/MatchdayHero";

// ─── Stat icons that antd does not ship ─────────────────────────────────────

/** Stacked layers: players placed into squads. */
export const LayersIcon: React.FC = () => (
    <svg
        viewBox="0 0 24 24"
        width="1em"
        height="1em"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
        strokeLinecap="round"
        aria-hidden
        focusable="false"
    >
        <path d="M12 3 2.5 8 12 13l9.5-5L12 3Z" />
        <path d="m2.5 12 9.5 5 9.5-5" />
        <path d="m2.5 16 9.5 5 9.5-5" />
    </svg>
);

/** Goalkeeper gloves, the same picture the squads use. */
export const GlovesIcon: React.FC = () => (
    <img className="tbh-stat__img" src={require("../../../assets/red-gloves.png")} alt="" />
);

/** Captain's armband. */
export const ArmbandIcon: React.FC = () => <span className="tbh-armband">C</span>;

// ─── Hero ───────────────────────────────────────────────────────────────────

export interface TournamentHeroStat {
    key: string;
    label: string;
    value: React.ReactNode;
    icon: React.ReactNode;
    /** Icon colour. */
    color: string;
    /** Number colour; white when left out. */
    valueColor?: string;
    title?: string;
}

interface TournamentHeroProps {
    kicker?: React.ReactNode;
    icon: React.ReactNode;
    title: React.ReactNode;
    /** Shown after the title, e.g. the status pill. */
    titleExtra?: React.ReactNode;
    meta?: { icon: React.ReactNode; text: React.ReactNode }[];
    /** Top-right corner, e.g. the kick-off countdown. */
    aside?: React.ReactNode;
    stats: TournamentHeroStat[];
    /** Bottom strip, left: navigation. */
    toolbar?: React.ReactNode;
    /** Bottom strip, right: the page's tools. */
    actions?: React.ReactNode;
}

/**
 * Floodlit-stadium header for a single tournament. Carries the club-hero class so buttons and
 * inputs inside it pick up the shared glass styling.
 */
const TournamentHero: React.FC<TournamentHeroProps> = ({
    kicker = "Tournament",
    icon,
    title,
    titleExtra,
    meta,
    aside,
    stats,
    toolbar,
    actions,
}) => (
    <section className="club-hero club-rise tbh">
        <div className="tbh-stage" aria-hidden>
            <div className="tbh-stage__crowd" />
            <div className="tbh-stage__pitch" />
        </div>
        <span className="tbh-trim tbh-trim--top" aria-hidden />
        <span className="tbh-trim tbh-trim--corner" aria-hidden />

        {/* Decorative: sits low on the right, under the countdown and clear of the title. */}
        <div className="tbh-art" aria-hidden>
            <StadiumArt />
        </div>

        <div className="tbh-main">
            <div className="tbh-identity">
                <div className="club-hero__badge">{icon}</div>
                <div className="tbh-identity__text">
                    <div className="club-hero__kicker">{kicker}</div>
                    <h1 className="club-hero__title">
                        <span className="tbh-title__text">{title}</span>
                        {titleExtra}
                    </h1>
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

            {aside && <div className="tbh-aside">{aside}</div>}

            <div className="tbh-stats">
                {stats.map((s) => (
                    <div
                        key={s.key}
                        className="tbh-stat"
                        title={s.title}
                        style={{ "--c": s.color, "--v": s.valueColor ?? "#FFFFFF" } as React.CSSProperties}
                    >
                        <span className="tbh-stat__icon">{s.icon}</span>
                        <span className="tbh-stat__text">
                            <span className="tbh-stat__value">{s.value}</span>
                            <span className="tbh-stat__label">{s.label}</span>
                        </span>
                    </div>
                ))}
            </div>
        </div>

        {(toolbar || actions) && (
            <div className="tbh-toolbar">
                <div className="club-hero__actions">{toolbar}</div>
                <div className="club-hero__actions">{actions}</div>
            </div>
        )}
    </section>
);

export default TournamentHero;
