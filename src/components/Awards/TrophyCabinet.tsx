import React, { CSSProperties } from "react";
import { Popover, Skeleton } from "antd";
import { TrophyFilled } from "@ant-design/icons";
import { Link } from "react-router-dom";
import { useGetPlayerBadgesQuery } from "../../state/features/points/pointsSlice";
import { IBadge, IPlayerBadges } from "../../state/features/points/pointsTypes";
import AwardBadge from "./AwardBadge";
import { badgeName } from "./badgeDesigns";
import { dayLabel, earningWhen } from "./awardDates";
import "./TrophyCabinet.css";

/** Earnings listed in a badge's details before "and N more". */
const EARNINGS_SHOWN = 8;

/** Badge width on a tile, earned or locked alike, so the row lines up. */
const TILE_BADGE = 96;

const times = (count: number) => (count === 1 ? "Once" : `${count} times`);

const badgeKey = (badge: IBadge) => `${badge.type}-${badge.tier ?? ""}`;

/** The progress ring's radius in its 100-wide box, and the length of its full circle. */
const RING_R = 44;
const RING_C = 2 * Math.PI * RING_R;

/** The badge earned most recently; on a tie, the first in the club's order. */
const newest = (badges: IBadge[]) =>
    badges.reduce<IBadge | undefined>(
        (best, badge) => (badge.lastEarnedOn && (!best?.lastEarnedOn || badge.lastEarnedOn > best.lastEarnedOn) ? badge : best),
        undefined,
    );

/** Every time the badge was earned, newest first: when, how, and the match where there is one. */
function Earnings({ badge }: { badge: IBadge }) {
    const shown = badge.earnings.slice(0, EARNINGS_SHOWN);
    const more = badge.earnings.length - shown.length;
    return (
        <div className="tc-pop">
            <b className="tc-pop__title">{badgeName(badge.label, badge.tierLabel)}</b>
            <span className="tc-pop__soft">{badge.description}</span>
            <ol className="tc-pop__list">
                {shown.map((earning, i) => (
                    <li key={`${earning.earnedOn}-${earning.matchId ?? earning.period ?? i}`}>
                        <span className="tc-pop__when">{earningWhen(badge.type, earning)}</span>
                        {earning.matchId ? (
                            <Link to={`/fixtures/${earning.matchId}`} className="tc-pop__detail">
                                {earning.detail || "See the match"}
                            </Link>
                        ) : (
                            <span className="tc-pop__detail">{earning.detail}</span>
                        )}
                    </li>
                ))}
            </ol>
            {more > 0 && <span className="tc-pop__soft">and {more} more</span>}
        </div>
    );
}

/** The award's name, with its tier under it when it has one. */
function TileName({ badge }: { badge: IBadge }) {
    return (
        <span className="tc__name">
            {badge.label}
            {badge.tierLabel && <small>{badge.tierLabel}</small>}
        </span>
    );
}

/** An earned badge: lit, with how often and when last, tagged when it is the latest; opens its history. */
function EarnedTile({ badge, latest }: { badge: IBadge; latest: boolean }) {
    return (
        <Popover content={<Earnings badge={badge} />} trigger="click" color="#0E1830" placement="bottom">
            <button
                type="button"
                className="tc__tile tc__tile--earned"
                aria-label={`${badgeName(badge.label, badge.tierLabel)}: earned ${times(badge.count).toLowerCase()}.${latest ? " The latest award." : ""} Show when.`}
            >
                {latest && (
                    <span className="tc__tag" aria-hidden>
                        Latest
                    </span>
                )}
                <AwardBadge
                    type={badge.type}
                    tier={badge.tier}
                    label={badge.label}
                    tierLabel={badge.tierLabel}
                    count={badge.count}
                    size={TILE_BADGE}
                    decorative
                />
                <TileName badge={badge} />
                <span className="tc__meta">
                    {times(badge.count)}
                    {badge.lastEarnedOn && ` · last ${dayLabel(badge.lastEarnedOn)}`}
                </span>
            </button>
        </Popover>
    );
}

/** A badge still to earn: in grey, saying what it takes. */
function LockedTile({ badge }: { badge: IBadge }) {
    return (
        <div className="tc__tile tc__tile--locked">
            <AwardBadge
                type={badge.type}
                tier={badge.tier}
                label={badge.label}
                tierLabel={badge.tierLabel}
                size={TILE_BADGE}
                locked
                decorative
            />
            <TileName badge={badge} />
            <span className="tc__sr">Not earned yet.</span>
            <span className="tc__how">{badge.description}</span>
        </div>
    );
}

/**
 * The cabinet at a glance, laid out like a tile beside them: a ring of how much of the set is
 * unlocked where a badge would be, and the awards won under it.
 */
function Summary({ data, won }: { data: IPlayerBadges; won: number }) {
    const gradient = `tc-ring-${React.useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
    const share = data.total ? data.unlocked / data.total : 0;

    return (
        <div className="tc__summary">
            <span className="tc__ring" style={{ "--tc-ring-c": RING_C } as CSSProperties}>
                <svg viewBox="0 0 100 100" aria-hidden focusable="false">
                    <defs>
                        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" stopColor="#F5D56E" />
                            <stop offset="100%" stopColor="#C6A15B" />
                        </linearGradient>
                    </defs>
                    <circle className="tc__ring-track" cx={50} cy={50} r={RING_R} />
                    {data.unlocked > 0 && (
                        <circle
                            className="tc__ring-fill"
                            cx={50}
                            cy={50}
                            r={RING_R}
                            stroke={`url(#${gradient})`}
                            strokeDasharray={RING_C}
                            strokeDashoffset={RING_C * (1 - share)}
                            transform="rotate(-90 50 50)"
                        />
                    )}
                </svg>
                <span className="tc__ring-text">
                    <b>{data.unlocked}</b>
                    <small>of {data.total}</small>
                </span>
            </span>
            <span className="tc__sum-text">
                <span className="tc__sum-title">Badges unlocked</span>
                <span className="tc__sum-meta">
                    {won} {won === 1 ? "award" : "awards"} won
                </span>
            </span>
        </div>
    );
}

interface Props {
    playerId: number;
    /** Your own profile speaks to you. */
    isOwn: boolean;
}

/**
 * The badges on a profile: a summary of what has been won beside one row of every badge there is,
 * the earned ones first and lit (each opening its history, the newest tagged), then the ones still
 * to earn, in grey, saying what each takes. Both groups keep the club's order.
 */
export default function TrophyCabinet({ playerId, isOwn }: Props) {
    const { data, isLoading, isError } = useGetPlayerBadgesQuery({ playerId }, { skip: !playerId });
    const earned = data?.badges.filter((badge) => badge.count > 0) ?? [];
    const locked = data?.badges.filter((badge) => badge.count === 0) ?? [];
    const won = earned.reduce((sum, badge) => sum + badge.count, 0);
    // Worth pointing out only among several.
    const latest = earned.length > 1 ? newest(earned) : undefined;

    return (
        <section className="pf-panel tc club-rise" aria-label="Trophy cabinet">
            <div className="tc__in">
                <header className="tc__head">
                    <h2 className="tc__title">
                        <TrophyFilled aria-hidden /> Trophy cabinet
                    </h2>
                    {earned.length > 0 && <span className="tc__hint">select a badge for its history</span>}
                </header>

                {isLoading ? (
                    <div className="tc__loading">
                        <Skeleton active title={false} paragraph={{ rows: 3 }} />
                    </div>
                ) : isError || !data ? (
                    <p className="tc__empty">Couldn't load the badges.</p>
                ) : (
                    <div className="tc__body">
                        <Summary data={data} won={won} />

                        <div className="tc__main">
                            {earned.length === 0 && (
                                <p className="tc__empty">
                                    {isOwn
                                        ? "No badges yet. Be named Man of the Match or top a match day to earn your first."
                                        : "No badges yet."}
                                </p>
                            )}
                            <ul className="tc__grid">
                                {earned.map((badge) => (
                                    <li key={badgeKey(badge)}>
                                        <EarnedTile badge={badge} latest={badge === latest} />
                                    </li>
                                ))}
                                {locked.map((badge) => (
                                    <li key={badgeKey(badge)}>
                                        <LockedTile badge={badge} />
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
}
