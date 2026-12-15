import React, { useMemo, useState } from "react";
import { Segmented, Select, Spin } from "antd";
import { ArrowRightOutlined, TeamOutlined, TrophyFilled } from "@ant-design/icons";
import { useGetRankingsQuery } from "../../state/features/points/pointsSlice";
import stadium from "../../assets/rankings/stadium.jpg";
import { IMonthlyAward, IRankingRow, IRankings } from "../../state/features/points/pointsTypes";
import { GROUP_LABEL, PositionGroup, positionGroup } from "../../utils/playerStatsUtils";
import AwardSpotlights from "../Awards/AwardSpotlights";
import DayAwardHistory from "../Awards/DayAwardHistory";
import PeriodRanking, { RankingTarget } from "../Awards/PeriodRanking";
import LitTiles, { LitTile } from "./LitTiles";
import NextMatchday from "./NextMatchday";
import PerformanceTrend from "./PerformanceTrend";
import PodiumChase from "./PodiumChase";
import PotmHero, { heroPodium } from "./PotmHero";
import RankTable, { OVERVIEW_COLUMNS } from "./RankTable";
import { BallIcon, BarsIcon, BootIcon, CalendarIcon, PlayersIcon, TrophyIcon } from "./SportIcons";
import TeamStats from "./TeamStats";
import { CATEGORIES, RankingCategory, currentClubMonth, monthLabel, rankFor, shiftMonth } from "./pointsUtils";
import "./RankingsOverview.css";

type Photos = Record<number, string | undefined>;

/** The leaderboard's period: all time, the season (the calendar year) or the month on stage. */
export type Board = "all" | "season" | "month";

const LEADERBOARD_SHOWN = 10;

const sumOf = (rows: IRankingRow[], pick: (r: IRankingRow) => number) => rows.reduce((total, r) => total + pick(r), 0);

/** The month's headline numbers, each on its own lit tile; a finished month is compared with the one before. */
function MonthTiles({ month, rankings, previous }: { month: string; rankings?: IRankings; previous?: IRankings }) {
    const rows = rankings?.rows ?? [];
    const running = month === currentClubMonth();
    const points = sumOf(rows, (r) => r.points);
    const before = previous ? sumOf(previous.rows, (r) => r.points) : null;
    // A running month is only part-way through: set against a whole month it would always look like a fall.
    const change = !running && before ? Math.round(((points - before) / before) * 100) : null;
    // A tile is lit in its tone; its icon may shine in a lighter ink of its own.
    const tiles: LitTile[] = [
        {
            icon: <BarsIcon />,
            tone: "#3D8BFF",
            label: "Points",
            value: points,
            extra:
                change !== null ? (
                    <span className={`rk-kpit__delta ${change >= 0 ? "is-up" : "is-down"}`}>
                        {change >= 0 ? "▲" : "▼"} {change >= 0 ? "+" : "−"}
                        {Math.abs(change)}% <span className="rk-faint">vs {monthLabel(shiftMonth(month, -1), true)}</span>
                    </span>
                ) : running ? (
                    <span className="rk-kpit__delta rk-faint">so far</span>
                ) : null,
        },
        { icon: <CalendarIcon />, tone: "#22C3E6", label: "Matches", value: rankings?.matchesCounted ?? 0 },
        { icon: <PlayersIcon />, tone: "#F2A23A", label: "Players", value: rows.length },
        { icon: <BallIcon />, tone: "#2BD47A", label: "Goals", value: sumOf(rows, (r) => r.goals) },
        // The boot is wider than it is tall: a size up, it stands as tall as the icons beside it.
        { icon: <BootIcon size="1.2em" />, tone: "#3D9BFF", ink: "#3CC4FF", label: "Assists", value: sumOf(rows, (r) => r.assists) },
        { icon: <TrophyIcon />, tone: "#E2B93B", label: "MOTM", value: sumOf(rows, (r) => r.motmAwards) },
    ];
    return <LitTiles tiles={tiles} label={`${monthLabel(month)} in numbers`} />;
}

type PositionFilter = "ALL" | PositionGroup;

const POSITIONS: Array<{ value: PositionFilter; label: string }> = [
    { value: "ALL", label: "All Positions" },
    ...(["GK", "DEF", "MID", "FWD"] as PositionGroup[]).map((group) => ({ value: group, label: GROUP_LABEL[group] })),
];

/**
 * The points table for all time, the season or the month, narrowed to a position if asked: games,
 * goals, assists and Men of the Match beside the points, and how far each player moved since the
 * last match day.
 */
function Leaderboard({
    rankings,
    loading,
    board,
    onBoard,
    month,
    season,
    photos,
    meId,
    onPlayer,
}: {
    rankings?: IRankings;
    loading: boolean;
    board: Board;
    onBoard: (board: Board) => void;
    month: string;
    season: string;
    photos: Photos;
    meId?: number;
    onPlayer: (playerId: number) => void;
}) {
    const [group, setGroup] = useState<PositionFilter>("ALL");
    const ranked = useMemo(() => rankFor(CATEGORIES[0], rankings?.rows ?? [], 0), [rankings]);
    const shown = group === "ALL" ? ranked : ranked.filter(({ row }) => positionGroup(row.playingPosition) === group);
    const thisYear = currentClubMonth().slice(0, 4) === season;
    const scope = board === "all" ? "All-time" : board === "season" ? `Season ${season}` : monthLabel(month);

    return (
        <section className="rk-panel rk-lb" id="rk-leaderboard" aria-label={`Points leaderboard, ${scope}`}>
            <div className="rk-phead rk-phead--big">
                <TrophyFilled className="rk-gold" aria-hidden />
                {/* The switch beside it names the period. */}
                <h2>Overall Leaderboard</h2>
                <span className="rk-phead__meta rk-lb__tools">
                    <Segmented
                        className="rk-pill-switch"
                        value={board}
                        onChange={(v) => onBoard(v as Board)}
                        options={[
                            { value: "all", label: "All-Time" },
                            { value: "season", label: thisYear ? "This Season" : `Season ${season}` },
                            { value: "month", label: month === currentClubMonth() ? "This Month" : monthLabel(month, true) },
                        ]}
                    />
                    <Select
                        value={group}
                        onChange={setGroup}
                        options={POSITIONS}
                        popupMatchSelectWidth={false}
                        aria-label="Position"
                        variant="borderless"
                        prefix={<TeamOutlined />}
                        className="rk-pill-select rk-lb__position"
                    />
                </span>
            </div>
            {loading && !rankings ? (
                <div className="rk-empty">
                    <Spin />
                </div>
            ) : ranked.length === 0 ? (
                <div className="rk-empty">No completed matches in this period yet.</div>
            ) : shown.length === 0 ? (
                <div className="rk-empty">No {GROUP_LABEL[group as PositionGroup].toLowerCase()} players in this period.</div>
            ) : (
                <RankTable
                    category={CATEGORIES[0]}
                    rows={shown}
                    photos={photos}
                    meId={meId}
                    onOpen={onPlayer}
                    limit={LEADERBOARD_SHOWN}
                    columns={OVERVIEW_COLUMNS}
                    movementSince={rankings?.movementSince}
                    dense
                />
            )}
        </section>
    );
}

interface Props {
    /** The month the stage is about: the running one unless another is picked. */
    month: string;
    board: Board;
    onBoard: (board: Board) => void;
    awards: IMonthlyAward[];
    photos: Photos;
    meId?: number;
    onPlayer: (playerId: number, month?: string | null) => void;
    /** Opens a match's page. */
    onMatch: (matchId: number) => void;
    onTab: (tab: RankingCategory | "potm", awardMonth?: string) => void;
}

/**
 * The club's dashboard, a night at the stadium: the next match day while one is coming (only on
 * the running month, the page's home view); Player of the Month on a stage (the race so far
 * while the month runs, the winners once published) with the chase for first beside it; the month
 * in numbers; the latest Player of the Day and of the Week, and the latest match day's Men of the Match; then the leaderboard,
 * the club's trend and season, and the Players of the Day before. A day's or a week's whole ranking
 * opens over the page from its card or its date in the history.
 */
export default function RankingsOverview({ month, board, onBoard, awards, photos, meId, onPlayer, onMatch, onTab }: Props) {
    const running = month === currentClubMonth();
    const season = month.slice(0, 4);
    const { data: monthRankings, isFetching: monthLoading } = useGetRankingsQuery({ month });
    const { data: previous } = useGetRankingsQuery({ month: shiftMonth(month, -1) }, { skip: running });
    const { data: allTime, isFetching: allLoading } = useGetRankingsQuery({ month: null }, { skip: board !== "all" });
    const { data: seasonRankings, isFetching: seasonLoading } = useGetRankingsQuery({ season }, { skip: board !== "season" });
    const [ranking, setRanking] = useState<RankingTarget | null>(null);

    const award = awards.find((a) => a.month === month && a.status === "PUBLISHED") ?? null;
    const podium = heroPodium(month, award, monthRankings?.rows, monthRankings?.matchesCounted ?? 0, running);
    const boardRankings = board === "all" ? allTime : board === "season" ? seasonRankings : monthRankings;
    const boardLoading = board === "all" ? allLoading : board === "season" ? seasonLoading : monthLoading;
    // A player's points open at the board's month; all time and the season open at the running month.
    const boardMonth = board === "month" ? month : null;

    return (
        <div className="rk-ov">
            {running && <NextMatchday />}
            <PotmHero
                podium={podium}
                photos={photos}
                onPlayer={(id) => onPlayer(id, month)}
                ribbon
                compact
                decor
                backdrop={stadium}
                aside={
                    <PodiumChase
                        podium={podium}
                        rows={monthRankings?.rows ?? []}
                        photos={photos}
                        meId={meId}
                        onPlayer={(id) => onPlayer(id, month)}
                    />
                }
                footer={
                    <button type="button" className="rk-link" onClick={() => onTab("potm", award?.month)}>
                        Award archive <ArrowRightOutlined />
                    </button>
                }
            />
            <MonthTiles month={month} rankings={monthRankings} previous={previous} />
            <AwardSpotlights photos={photos} onPlayer={onPlayer} onMatch={onMatch} onRanking={setRanking} />
            <div className="rk-ov__grid">
                <Leaderboard
                    rankings={boardRankings}
                    loading={boardLoading}
                    board={board}
                    onBoard={onBoard}
                    month={month}
                    season={season}
                    photos={photos}
                    meId={meId}
                    onPlayer={(id) => onPlayer(id, boardMonth)}
                />
                <div className="rk-ov__mid">
                    <PerformanceTrend month={month} />
                    <TeamStats season={season} />
                </div>
                <DayAwardHistory photos={photos} onPlayer={onPlayer} onRanking={setRanking} />
            </div>
            {ranking && (
                <PeriodRanking
                    // A new target opens fresh, at its own day.
                    key={`${ranking.period}-${ranking.day}`}
                    {...ranking}
                    photos={photos}
                    meId={meId}
                    onPlayer={onPlayer}
                    onClose={() => setRanking(null)}
                />
            )}
        </div>
    );
}
