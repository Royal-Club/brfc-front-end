import React from "react";
import { Popover, Skeleton, Tooltip } from "antd";
import { TrophyFilled } from "@ant-design/icons";
import { Link } from "react-router-dom";
import { useGetPlayerBadgesQuery } from "../../state/features/points/pointsSlice";
import { IBadge } from "../../state/features/points/pointsTypes";
import AwardBadge from "./AwardBadge";
import { badgeName } from "./badgeDesigns";
import { dayLabel, earningWhen } from "./awardDates";
import "./TrophyCabinet.css";

/** Earnings listed in a badge's details before "and N more". */
const EARNINGS_SHOWN = 8;

const times = (count: number) => (count === 1 ? "Once" : `${count} times`);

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

interface Props {
    playerId: number;
    /** Your own profile speaks to you. */
    isOwn: boolean;
}

/**
 * The badges on a profile: everything earned on the shelf, biggest first in the club's order, each
 * opening its history; then what there is still to earn, small and locked.
 */
export default function TrophyCabinet({ playerId, isOwn }: Props) {
    const { data, isLoading, isError } = useGetPlayerBadgesQuery({ playerId }, { skip: !playerId });
    const earned = data?.badges.filter((badge) => badge.count > 0) ?? [];
    const locked = data?.badges.filter((badge) => badge.count === 0) ?? [];

    return (
        <section className="pf-panel tc club-rise" aria-label="Trophy cabinet">
            <header className="tc__head">
                <h2 className="tc__title">
                    <TrophyFilled aria-hidden /> Trophy cabinet
                </h2>
                {data && (
                    <span className="tc__tally">
                        <b>{data.unlocked}</b> of {data.total} unlocked
                    </span>
                )}
            </header>

            {isLoading ? (
                <div className="tc__body">
                    <Skeleton active title={false} paragraph={{ rows: 3 }} />
                </div>
            ) : isError || !data ? (
                <p className="tc__empty">Couldn't load the badges.</p>
            ) : (
                <div className="tc__body">
                    {earned.length === 0 ? (
                        <p className="tc__empty">
                            {isOwn
                                ? "No badges yet. Be named Man of the Match or top a match day to earn your first."
                                : "No badges yet."}
                        </p>
                    ) : (
                        <ul className="tc__shelf">
                            {earned.map((badge) => (
                                <li key={`${badge.type}-${badge.tier ?? ""}`}>
                                    <Popover content={<Earnings badge={badge} />} trigger="click" color="#0E1830" placement="bottom">
                                        <button
                                            type="button"
                                            className="tc__item"
                                            aria-label={`${badgeName(badge.label, badge.tierLabel)}: earned ${times(badge.count).toLowerCase()}. Show when.`}
                                        >
                                            <AwardBadge
                                                type={badge.type}
                                                tier={badge.tier}
                                                label={badge.label}
                                                tierLabel={badge.tierLabel}
                                                count={badge.count}
                                                size={108}
                                                decorative
                                            />
                                            <span className="tc__name">
                                                {badge.label}
                                                {badge.tierLabel && <small>{badge.tierLabel}</small>}
                                            </span>
                                            <span className="tc__meta">
                                                {times(badge.count)}
                                                {badge.lastEarnedOn && ` · last ${dayLabel(badge.lastEarnedOn)}`}
                                            </span>
                                        </button>
                                    </Popover>
                                </li>
                            ))}
                        </ul>
                    )}

                    {locked.length > 0 && (
                        <div className="tc__locked">
                            <span className="tc__locked-title">Still to earn</span>
                            <ul className="tc__locked-list">
                                {locked.map((badge) => (
                                    <li key={`${badge.type}-${badge.tier ?? ""}`}>
                                        <Tooltip title={badge.description} color="#0E1830">
                                            <span
                                                className="tc__locked-item"
                                                tabIndex={0}
                                                aria-label={`${badgeName(badge.label, badge.tierLabel)}, not earned yet: ${badge.description}`}
                                            >
                                                <AwardBadge
                                                    type={badge.type}
                                                    tier={badge.tier}
                                                    label={badge.label}
                                                    tierLabel={badge.tierLabel}
                                                    size={60}
                                                    locked
                                                    decorative
                                                />
                                                <span>
                                                    {badge.label}
                                                    {badge.tierLabel && <small>{badge.tierLabel}</small>}
                                                </span>
                                            </span>
                                        </Tooltip>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}
