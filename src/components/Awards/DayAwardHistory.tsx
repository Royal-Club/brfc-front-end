import React, { useState } from "react";
import { Spin } from "antd";
import { ArrowRightOutlined, CalendarOutlined, OrderedListOutlined, TrophyFilled } from "@ant-design/icons";
import { useGetPeriodAwardsQuery } from "../../state/features/points/pointsSlice";
import { Face } from "../Rankings/RankingRows";
import { RECENT_DAYS, monthOf } from "./AwardSpotlights";
import { dayHeading } from "./awardDates";
import type { RankingTarget } from "./PeriodRanking";

type Photos = Record<number, string | undefined>;

/** How far back "View all" reaches: about three months of match days. */
const ALL_DAYS = 30;

interface Props {
    photos: Photos;
    /** Opens the player's points, at the month the award was won in. */
    onPlayer: (playerId: number, month: string) => void;
    /** Opens a match day's whole ranking. */
    onRanking: (target: RankingTarget) => void;
}

/**
 * The Players of the Day, latest first: who won each match day, with the points, goals, assists and
 * matches behind it, and each day's date opening everyone's place in it. The latest leads in gold.
 */
export default function DayAwardHistory({ photos, onPlayer, onRanking }: Props) {
    const [all, setAll] = useState(false);
    // The same request as the Player of the Day card until more is asked for.
    const { data, isLoading, isFetching, isError } = useGetPeriodAwardsQuery({ period: "DAY", limit: all ? ALL_DAYS : RECENT_DAYS });
    const days = data ?? [];

    return (
        <section className="rk-panel dh" aria-label="Player of the Day award history">
            <div className="rk-phead">
                <TrophyFilled className="rk-gold" aria-hidden />
                <h2>Player of the Day – Award History</h2>
                <span className="rk-phead__meta">
                    {(days.length >= RECENT_DAYS || all) && (
                        <button type="button" className="rk-link" onClick={() => setAll((v) => !v)} disabled={isFetching}>
                            {all ? "Latest Only" : "View All"} <ArrowRightOutlined />
                        </button>
                    )}
                </span>
            </div>
            {isLoading ? (
                <div className="rk-empty">
                    <Spin size="small" />
                </div>
            ) : isError ? (
                <div className="rk-empty">Couldn't load the award history.</div>
            ) : days.length === 0 ? (
                <div className="rk-empty">No completed match day yet.</div>
            ) : (
                <ol className={`dh__list${all ? " dh__list--all" : ""}`}>
                    {days.map((day, i) => {
                        const winners = day.winners;
                        const first = winners[0];
                        const one = winners.length === 1 && first.playerId != null;
                        return (
                            <li key={day.firstDay} className={`dh__row${i === 0 ? " is-latest" : ""}${one ? " is-one" : ""}`}>
                                <span className="dh__n">{i + 1}</span>
                                <Face src={first?.playerId != null ? photos[first.playerId] : undefined} name={first?.playerName ?? "—"} size={36} />
                                <span className="dh__who">
                                    <b>
                                        {winners.length === 0
                                            ? "No winner"
                                            : winners.map((row, j) => (
                                                  <React.Fragment key={row.playerId ?? row.playerName}>
                                                      {j > 0 && " & "}
                                                      <button
                                                          type="button"
                                                          className="dh__name"
                                                          disabled={row.playerId == null}
                                                          onClick={() => row.playerId != null && onPlayer(row.playerId, monthOf(day))}
                                                      >
                                                          {row.playerName}
                                                      </button>
                                                  </React.Fragment>
                                              ))}
                                    </b>
                                    {first && (
                                        <small>
                                            <span aria-hidden>
                                                <span className="dh__pts">{first.points} pts</span> • {first.goals}G • {first.assists}A •{" "}
                                                {first.matches}M
                                            </span>
                                            <span className="rk-sr">
                                                {`${first.points} points, ${first.goals} goals, ${first.assists} assists, ${first.matches} ${first.matches === 1 ? "match" : "matches"}`}
                                            </span>
                                        </small>
                                    )}
                                </span>
                                <button
                                    type="button"
                                    className="dh__when"
                                    onClick={() => onRanking({ period: "DAY", day: day.firstDay, days: days.map((d) => d.firstDay) })}
                                    aria-label={`Day ranking, ${dayHeading(day.firstDay)}${day.decided ? "" : day.live ? ", live" : ", in progress"}`}
                                    title="Everyone's points that day"
                                >
                                    <CalendarOutlined aria-hidden /> {dayHeading(day.firstDay)}
                                    {!day.decided && <em>{day.live ? "Live" : "In progress"}</em>}
                                    <OrderedListOutlined className="dh__rank" aria-hidden />
                                </button>
                            </li>
                        );
                    })}
                </ol>
            )}
        </section>
    );
}
