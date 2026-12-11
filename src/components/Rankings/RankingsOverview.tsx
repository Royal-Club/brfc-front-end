import React, { CSSProperties, ReactNode, useMemo } from "react";
import { Segmented, Spin } from "antd";
import {
    ArrowRightOutlined,
    BarChartOutlined,
    CalendarOutlined,
    ShareAltOutlined,
    StarFilled,
    TeamOutlined,
    TrophyFilled,
} from "@ant-design/icons";
import { useGetRankingsQuery } from "../../state/features/points/pointsSlice";
import { IMonthlyAward, IRankingRow, IRankings } from "../../state/features/points/pointsTypes";
import MatchEventIcon from "../Tournaments/Fixtures/MatchEventIcon";
import PeriodAwards from "../Awards/PeriodAwards";
import PotmHero, { heroPodium } from "./PotmHero";
import PodiumChase from "./PodiumChase";
import RankTable from "./RankTable";
import { Face } from "./RankingRows";
import { CATEGORIES, MEDAL_COLOR, RankingCategory, currentClubMonth, monthLabel, rankFor, shiftMonth } from "./pointsUtils";

type Photos = Record<number, string | undefined>;
export type Board = "all" | "month";

const LEADERBOARD_SHOWN = 10;

const medal = (rank: number): CSSProperties => ({ ["--medal" as string]: MEDAL_COLOR[rank - 1] ?? "transparent" });

const sumOf = (rows: IRankingRow[], pick: (r: IRankingRow) => number) => rows.reduce((total, r) => total + pick(r), 0);

/** The month's headline numbers; a finished month is compared with the one before it. */
function MonthTiles({ month, rankings, previous }: { month: string; rankings?: IRankings; previous?: IRankings }) {
    const rows = rankings?.rows ?? [];
    const running = month === currentClubMonth();
    const points = sumOf(rows, (r) => r.points);
    const before = previous ? sumOf(previous.rows, (r) => r.points) : null;
    // A running month is only part-way through: set against a whole month it would always look like a fall.
    const change = !running && before ? Math.round(((points - before) / before) * 100) : null;
    const tiles: Array<{ icon: ReactNode; tone: string; label: string; value: number; extra?: ReactNode }> = [
        {
            icon: <BarChartOutlined />,
            tone: "#9887ef",
            label: "Points",
            value: points,
            extra:
                change !== null ? (
                    <span className={`rk-kpit__delta ${change >= 0 ? "is-up" : "is-down"}`}>
                        {change >= 0 ? "▲" : "▼"} {Math.abs(change)}%{" "}
                        <span className="rk-faint">vs {monthLabel(shiftMonth(month, -1), true)}</span>
                    </span>
                ) : running ? (
                    <span className="rk-kpit__delta rk-faint">so far</span>
                ) : null,
        },
        { icon: <CalendarOutlined />, tone: "#338ced", label: "Matches", value: rankings?.matchesCounted ?? 0 },
        { icon: <TeamOutlined />, tone: "#e76624", label: "Players", value: rows.length },
        { icon: <MatchEventIcon type="GOAL" size={20} />, tone: "#0aac23", label: "Goals", value: sumOf(rows, (r) => r.goals) },
        { icon: <ShareAltOutlined />, tone: "#00a888", label: "Assists", value: sumOf(rows, (r) => r.assists) },
        { icon: <TrophyFilled />, tone: "#D4AF37", label: "MOTM", value: sumOf(rows, (r) => r.motmAwards) },
    ];
    return (
        <ul className="rk-kpit" aria-label={`${monthLabel(month)} in numbers`}>
            {tiles.map((tile) => (
                <li key={tile.label} className="rk-panel rk-kpit__tile">
                    <span className="rk-kpit__icon" style={{ ["--tone" as string]: tile.tone }} aria-hidden>
                        {tile.icon}
                    </span>
                    <span className="rk-kpit__text">
                        <small>{tile.label}</small>
                        <span className="rk-kpit__value">
                            <b>{tile.value}</b>
                            {tile.extra}
                        </span>
                    </span>
                </li>
            ))}
        </ul>
    );
}

/** The points table, all time or for the month, with as many of the numbers as the width shows. */
function Leaderboard({
    rows,
    loading,
    board,
    onBoard,
    month,
    photos,
    meId,
    onPlayer,
}: {
    rows: IRankingRow[];
    loading: boolean;
    board: Board;
    onBoard: (board: Board) => void;
    month: string;
    photos: Photos;
    meId?: number;
    onPlayer: (playerId: number) => void;
}) {
    const ranked = useMemo(() => rankFor(CATEGORIES[0], rows, 0), [rows]);
    return (
        <section className="rk-panel" id="rk-leaderboard" aria-label="Points leaderboard">
            <div className="rk-phead rk-phead--big">
                <TrophyFilled className="rk-gold" aria-hidden />
                <h2>
                    {board === "all" ? "Overall leaderboard" : "Monthly ranking"}{" "}
                    <span className="rk-faint">({board === "all" ? "All-time" : monthLabel(month)})</span>
                </h2>
                <span className="rk-phead__meta">
                    <Segmented
                        size="small"
                        value={board}
                        onChange={(v) => onBoard(v as Board)}
                        options={[
                            { value: "all", label: "All-Time" },
                            { value: "month", label: month === currentClubMonth() ? "This Month" : monthLabel(month, true) },
                        ]}
                    />
                </span>
            </div>
            {loading && rows.length === 0 ? (
                <div className="rk-empty">
                    <Spin />
                </div>
            ) : rows.length === 0 ? (
                <div className="rk-empty">No completed matches in this period yet.</div>
            ) : (
                <RankTable category={CATEGORIES[0]} rows={ranked} photos={photos} meId={meId} onOpen={onPlayer} limit={LEADERBOARD_SHOWN} />
            )}
        </section>
    );
}

const TOP: Array<{ key: RankingCategory; title: string; icon: ReactNode }> = [
    { key: "goals", title: "Top goal scorers", icon: <MatchEventIcon type="GOAL" size={16} /> },
    { key: "assists", title: "Top assist providers", icon: <ShareAltOutlined /> },
    { key: "motm", title: "MOTM leaderboard", icon: <StarFilled /> },
];

/** The best three of another list, with the way to the whole of it. */
function TopThree({
    category,
    title,
    icon,
    rows,
    photos,
    onPlayer,
    onAll,
}: {
    category: RankingCategory;
    title: string;
    icon: ReactNode;
    rows: IRankingRow[];
    photos: Photos;
    onPlayer: (playerId: number) => void;
    onAll: () => void;
}) {
    const def = CATEGORIES.find((c) => c.key === category) ?? CATEGORIES[0];
    const ranked = rankFor(def, rows, 0).slice(0, 3);
    return (
        <section className="rk-panel" aria-label={title}>
            <div className="rk-phead">
                <span className="rk-gold" aria-hidden>
                    {icon}
                </span>
                <h2>{title}</h2>
                <span className="rk-phead__meta">
                    <button type="button" className="rk-link" onClick={onAll}>
                        View all <ArrowRightOutlined />
                    </button>
                </span>
            </div>
            {ranked.length === 0 ? (
                <p className="rk-note" style={{ paddingBottom: 10 }}>
                    {def.empty}
                </p>
            ) : (
                <ol className="rk-top3">
                    {ranked.map(({ row, rank }) => (
                        <li key={`${row.playerId}-${row.position}`}>
                            <button
                                type="button"
                                disabled={row.playerId == null}
                                onClick={() => row.playerId != null && onPlayer(row.playerId)}
                                aria-label={`${rank}. ${row.playerName}, ${def.value(row)} ${def.unit(row)}`}
                            >
                                <span className="rk-medal-badge" style={medal(rank)}>
                                    {rank}
                                </span>
                                <Face src={row.playerId != null ? photos[row.playerId] : undefined} name={row.playerName} size={30} />
                                <b>{row.playerName}</b>
                                <strong>{def.value(row)}</strong>
                            </button>
                        </li>
                    ))}
                </ol>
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
    onTab: (tab: RankingCategory | "potm", awardMonth?: string) => void;
}

/**
 * Everything at once: Player of the Month on a stage (the race so far while the month runs, the
 * winners once they are published) with the chasers beside it, the latest Player of the Day and
 * of the Week, the month in numbers, then the leaderboard with the best three scorers, providers
 * and Men of the Match beside it.
 */
export default function RankingsOverview({ month, board, onBoard, awards, photos, meId, onPlayer, onTab }: Props) {
    const running = month === currentClubMonth();
    const { data: monthRankings, isFetching: monthLoading } = useGetRankingsQuery({ month });
    const { data: previous } = useGetRankingsQuery({ month: shiftMonth(month, -1) }, { skip: running });
    const { data: allTime, isFetching: allLoading } = useGetRankingsQuery({ month: null }, { skip: board !== "all" });

    const award = awards.find((a) => a.month === month && a.status === "PUBLISHED") ?? null;
    const podium = heroPodium(month, award, monthRankings?.rows, monthRankings?.matchesCounted ?? 0, running);
    const boardRows = useMemo(() => (board === "all" ? allTime?.rows : monthRankings?.rows) ?? [], [board, allTime, monthRankings]);
    const boardMonth = board === "month" ? month : null;

    return (
        <>
            <PotmHero
                podium={podium}
                photos={photos}
                onPlayer={(id) => onPlayer(id, month)}
                ribbon
                compact
                aside={
                    <PodiumChase
                        podium={podium}
                        rows={monthRankings?.rows ?? []}
                        photos={photos}
                        meId={meId}
                        onPlayer={(id) => onPlayer(id, month)}
                        onFullRanking={() => {
                            onBoard("month");
                            document.getElementById("rk-leaderboard")?.scrollIntoView({ behavior: "smooth", block: "start" });
                        }}
                    />
                }
                footer={
                    <button type="button" className="rk-link" onClick={() => onTab("potm", award?.month)}>
                        Award archive <ArrowRightOutlined />
                    </button>
                }
            />
            <PeriodAwards photos={photos} onPlayer={onPlayer} />
            <MonthTiles month={month} rankings={monthRankings} previous={previous} />
            <div className="rk-split">
                <div className="rk-stack">
                    <Leaderboard
                        rows={boardRows}
                        loading={board === "all" ? allLoading : monthLoading}
                        board={board}
                        onBoard={onBoard}
                        month={month}
                        photos={photos}
                        meId={meId}
                        onPlayer={(id) => onPlayer(id, boardMonth)}
                    />
                </div>
                <div className="rk-stack">
                    {TOP.map((top) => (
                        <TopThree
                            key={top.key}
                            category={top.key}
                            title={top.title}
                            icon={top.icon}
                            rows={boardRows}
                            photos={photos}
                            onPlayer={(id) => onPlayer(id, boardMonth)}
                            onAll={() => onTab(top.key)}
                        />
                    ))}
                </div>
            </div>
        </>
    );
}
