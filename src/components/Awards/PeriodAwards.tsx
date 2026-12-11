import React from "react";
import { Spin } from "antd";
import { useGetPeriodAwardsQuery } from "../../state/features/points/pointsSlice";
import { AwardPeriod, IPeriodAward, IRankingRow } from "../../state/features/points/pointsTypes";
import { Face } from "../Rankings/RankingRows";
import AwardBadge from "./AwardBadge";
import { dayLabel, weekLabel } from "./awardDates";
import "./PeriodAwards.css";

type Photos = Record<number, string | undefined>;

/** Periods asked for: the latest, and the ones before it listed under it. */
const HISTORY = 6;

const PERIODS: Record<AwardPeriod, { title: string; badge: string; pending: string; empty: string }> = {
    DAY: {
        title: "Player of the Day",
        badge: "PLAYER_OF_THE_DAY",
        pending: "Decided after the last match",
        empty: "No completed match day yet.",
    },
    WEEK: {
        title: "Player of the Week",
        badge: "PLAYER_OF_THE_WEEK",
        pending: "Decided when the week ends",
        empty: "No completed week yet.",
    },
};

const pts = (points: number) => `${points} ${points === 1 ? "pt" : "pts"}`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "Fri 11 Dec 2026" for a day, "7–13 Dec 2026" for a week. */
export const periodLabel = (award: Pick<IPeriodAward, "period" | "firstDay" | "lastDay">) =>
    award.period === "WEEK" ? weekLabel(award.firstDay, award.lastDay) : dayLabel(award.firstDay);

/** The month a period's points belong to, for the player's points page. */
const monthOf = (award: IPeriodAward) => award.firstDay.slice(0, 7);

/** Decided, being played right now, or waiting for what is left of it. */
function State({ award, pending }: { award: IPeriodAward; pending: string }) {
    if (award.decided) return <span className="rk-award__status rk-status--PUBLISHED">Decided</span>;
    if (award.live)
        return (
            <span className="rk-award__status rk-status--DRAFT pa__live">
                <span className="pa__dot" aria-hidden /> Live
            </span>
        );
    return (
        <span className="rk-award__status rk-status--DRAFT" title={pending}>
            In progress
        </span>
    );
}

/** The numbers behind a winner's points. */
const statLine = (row: IRankingRow) =>
    [pts(row.points), plural(row.goals, "goal"), plural(row.assists, "assist"), plural(row.matches, "match", "matches")].join(" · ");

function Card({
    period,
    photos,
    onPlayer,
}: {
    period: AwardPeriod;
    photos: Photos;
    onPlayer: (playerId: number, month: string) => void;
}) {
    const meta = PERIODS[period];
    const { data, isLoading, isError } = useGetPeriodAwardsQuery({ period, limit: HISTORY });
    const latest = data?.[0];
    const previous = data?.slice(1) ?? [];
    const winners = latest?.winners ?? [];
    const sole = winners.length === 1 ? winners[0] : null;
    const chasers = latest?.leaders.filter((row) => row.rank > 1).slice(0, 2) ?? [];
    const open = (row: IRankingRow, award: IPeriodAward) => row.playerId != null && onPlayer(row.playerId, monthOf(award));

    return (
        <section className="rk-panel pa" aria-label={meta.title}>
            <div className="rk-phead">
                <h2>{meta.title}</h2>
                <span className="rk-phead__meta">{latest && <State award={latest} pending={meta.pending} />}</span>
            </div>

            {isLoading ? (
                <div className="rk-empty">
                    <Spin />
                </div>
            ) : isError ? (
                <div className="rk-empty">Couldn't load the {meta.title}.</div>
            ) : !latest || winners.length === 0 ? (
                <div className="rk-empty">{meta.empty}</div>
            ) : (
                <>
                    <div className="pa__stage">
                        {/* The winner in the medallion; joint winners share the plain badge. */}
                        <AwardBadge
                            type={meta.badge}
                            label={meta.title}
                            size={112}
                            portrait={sole?.playerId != null ? { src: photos[sole.playerId], name: sole.playerName } : undefined}
                            decorative
                        />
                        <div className="pa__who">
                            <span className="pa__when">{periodLabel(latest)}</span>
                            {winners.map((row) => (
                                <button
                                    key={row.playerId ?? row.playerName}
                                    type="button"
                                    className="pa__name"
                                    disabled={row.playerId == null}
                                    onClick={() => open(row, latest)}
                                >
                                    {row.playerName}
                                </button>
                            ))}
                            <span className="pa__line">
                                {statLine(winners[0])}
                                {winners.length > 1 && <span className="rk-tie">Shared</span>}
                            </span>
                            <span className="pa__line rk-faint">
                                {plural(latest.matchesCounted, "match", "matches")} counted
                                {!latest.decided && ` · ${meta.pending.toLowerCase()}`}
                            </span>
                        </div>
                    </div>

                    {chasers.length > 0 && (
                        <ol className="pa__chasers" aria-label="Next best">
                            {chasers.map((row) => (
                                <li key={row.playerId ?? row.playerName}>
                                    <button type="button" disabled={row.playerId == null} onClick={() => open(row, latest)}>
                                        <span className="pa__rank">{row.rank}</span>
                                        <Face src={row.playerId != null ? photos[row.playerId] : undefined} name={row.playerName} size={24} />
                                        <b>{row.playerName}</b>
                                        <span className="rk-faint">{pts(row.points)}</span>
                                    </button>
                                </li>
                            ))}
                        </ol>
                    )}

                    {previous.length > 0 && (
                        <div className="pa__past">
                            <span className="pa__past-title">Before</span>
                            <ul>
                                {previous.map((award) => (
                                    <li key={award.firstDay}>
                                        <span className="pa__past-when">{periodLabel(award)}</span>
                                        <span className="pa__past-who">
                                            {award.winners.length === 0
                                                ? "—"
                                                : award.winners.map((row, i) => (
                                                      <React.Fragment key={row.playerId ?? row.playerName}>
                                                          {i > 0 && " & "}
                                                          <button
                                                              type="button"
                                                              className="rk-link"
                                                              disabled={row.playerId == null}
                                                              onClick={() => open(row, award)}
                                                          >
                                                              {row.playerName}
                                                          </button>
                                                      </React.Fragment>
                                                  ))}
                                        </span>
                                        <span className="rk-faint">{award.winners[0] ? pts(award.winners[0].points) : ""}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </>
            )}
        </section>
    );
}

interface Props {
    photos: Photos;
    /** Opens the player's points, at the month the award was won in. */
    onPlayer: (playerId: number, month: string) => void;
}

/**
 * Player of the Day and Player of the Week side by side: the latest winner of each on a badge with
 * their photo, the next two, and the winners before. Worked out live from the match points.
 */
export default function PeriodAwards({ photos, onPlayer }: Props) {
    return (
        <div className="pa-row">
            <Card period="DAY" photos={photos} onPlayer={onPlayer} />
            <Card period="WEEK" photos={photos} onPlayer={onPlayer} />
        </div>
    );
}
