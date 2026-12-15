import React, { useState } from "react";
import { Modal, Spin } from "antd";
import { LeftOutlined, RightOutlined, TrophyFilled } from "@ant-design/icons";
import { useGetPeriodAwardQuery } from "../../state/features/points/pointsSlice";
import { AwardPeriod } from "../../state/features/points/pointsTypes";
import RankTable, { PERIOD_COLUMNS } from "../Rankings/RankTable";
import { CATEGORIES } from "../Rankings/pointsUtils";
import { PERIODS, PeriodState, monthOf, periodLabel } from "./AwardSpotlights";
import { shiftDay } from "./awardDates";
import "./PeriodRanking.css";

type Photos = Record<number, string | undefined>;

/** Which ranking to open: a day or week, and the others it can step to. */
export interface RankingTarget {
    period: AwardPeriod;
    /** The period's first day, yyyy-MM-dd. */
    day: string;
    /** The periods to step through, newest first, as their first days; the opened one among them. */
    days: string[];
}

interface Props extends RankingTarget {
    photos: Photos;
    /** The signed-in player, highlighted where they appear. */
    meId?: number;
    /** Opens the player's points, at the month of the period. */
    onPlayer: (playerId: number, month: string) => void;
    onClose: () => void;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Everyone who played a match day (or a week) in award order: each player's points for it beside
 * what earned them, the Player of the Day at the top. Steps to the days before and after.
 */
export default function PeriodRanking({ period, day: opened, days, photos, meId, onPlayer, onClose }: Props) {
    const meta = PERIODS[period];
    const [day, setDay] = useState(opened);
    // The day asked for only: the one before stays out of sight while the next loads.
    const { currentData: award, isFetching, isError } = useGetPeriodAwardQuery({ period, day });
    const at = days.indexOf(day);
    const older = at >= 0 ? days[at + 1] : undefined;
    const newer = at > 0 ? days[at - 1] : undefined;
    const unit = period === "DAY" ? "day" : "week";
    // A week's last day is known before it loads: the heading never shows a one-day week.
    const lastDay = award?.lastDay ?? (period === "WEEK" ? shiftDay(day, 6) : day);

    const rows = award?.rankings ?? [];
    const mine = meId != null ? rows.find((r) => r.playerId === meId) : undefined;

    return (
        <Modal
            open
            onCancel={onClose}
            footer={null}
            width={880}
            className="pr-modal"
            title={
                <span className="pr__title">
                    <TrophyFilled className="pr__cup" aria-hidden />
                    {meta.ranking}
                </span>
            }
        >
            <div className="pr">
                <div className="pr__bar">
                    <span className="pr__step">
                        <button
                            type="button"
                            className="pr__arrow"
                            disabled={!older}
                            onClick={() => older && setDay(older)}
                            aria-label={`Previous ${unit}`}
                            title={`Previous ${unit}`}
                        >
                            <LeftOutlined />
                        </button>
                        <span className="pr__when" aria-live="polite">
                            {periodLabel({ period, firstDay: day, lastDay })}
                        </span>
                        <button
                            type="button"
                            className="pr__arrow"
                            disabled={!newer}
                            onClick={() => newer && setDay(newer)}
                            aria-label={`Next ${unit}`}
                            title={`Next ${unit}`}
                        >
                            <RightOutlined />
                        </button>
                    </span>
                    {award && (
                        <>
                            <span className="pr__meta">
                                {plural(award.matchesCounted, "match", "matches")} · {plural(rows.length, "player", "players")}
                                <PeriodState state={award} pending={meta.pending} />
                            </span>
                            {mine && (
                                <span className="pr__me">
                                    You: <b>{mine.tied ? `=${mine.rank}` : mine.rank}</b> of {rows.length} · <b>{mine.points}</b>{" "}
                                    {mine.points === 1 ? "pt" : "pts"}
                                </span>
                            )}
                        </>
                    )}
                </div>
                {!award && isFetching ? (
                    <div className="rk-empty">
                        <Spin />
                    </div>
                ) : isError ? (
                    <div className="rk-empty">Couldn't load the {unit}'s ranking.</div>
                ) : rows.length === 0 ? (
                    <div className="rk-empty">No completed match this {unit}.</div>
                ) : (
                    <>
                        <RankTable
                            category={CATEGORIES[0]}
                            rows={rows.map((row) => ({ row, rank: row.rank, tied: row.tied }))}
                            photos={photos}
                            meId={meId}
                            onOpen={(playerId) => award && onPlayer(playerId, monthOf(award))}
                            columns={PERIOD_COLUMNS}
                        />
                        <p className="rk-note pr__note">
                            Points from the {unit}'s completed matches. Level on points, more goals, then assists, Man of the Match
                            awards, hat-tricks, penalty saves and fewer cards decide; players level on all of them share the place.
                        </p>
                    </>
                )}
            </div>
        </Modal>
    );
}
