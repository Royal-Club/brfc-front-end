import React, { useMemo, useState } from "react";
import { ConfigProvider, Segmented, Select, Spin } from "antd";
import { ArrowLeftOutlined, CalendarOutlined, CrownFilled, FireFilled } from "@ant-design/icons";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useGetPlayerPointsQuery } from "../../state/features/points/pointsSlice";
import { IMonthPointsRow, IPeriodPointsSummary } from "../../state/features/points/pointsTypes";
import usePlayerPhotos from "../../hooks/usePlayerPhotos";
import { normalizeErrorMessage } from "../../utils/normalizeErrorMessage";
import { PANEL_THEME } from "../../theme/panelTheme";
import { Face } from "./RankingRows";
import { MatchLog } from "./MatchLog";
import { PointBreakdown } from "./PointBreakdown";
import LitTiles from "./LitTiles";
import { MonthlyPointsChart, PointsShare } from "./PlayerPointsCharts";
import PlayerStatBoard from "./PlayerStatBoard";
import { BarsIcon, CalendarIcon } from "./SportIcons";
import { MEDAL_COLOR, PLACE_LABEL, currentClubMonth, monthLabel, recentMonths } from "./pointsUtils";
import "./Rankings.css";

const rankText = (summary: IPeriodPointsSummary) =>
    summary.rank ? `${summary.tied ? "Joint " : ""}#${summary.rank} of ${summary.rankedPlayers}` : "Not ranked yet";

/** Where the player stands in the period, gold on the podium. */
function RankPill({ summary }: { summary: IPeriodPointsSummary }) {
    const podium = summary.rank != null && summary.rank <= 3;
    return <span className={`rk-kpit__rank${podium ? " is-podium" : ""}`}>{rankText(summary)}</span>;
}

type MatchFilter = "all" | "month" | "motm";

export default function PlayerPointsPage() {
    const { playerId: rawId } = useParams<{ playerId: string }>();
    const playerId = Number(rawId);
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const asked = params.get("month");
    const month = asked && /^\d{4}-\d{2}$/.test(asked) ? asked : currentClubMonth();
    const photos = usePlayerPhotos();

    const { data, isLoading, error } = useGetPlayerPointsQuery({ playerId, month }, { skip: !playerId });
    const [period, setPeriod] = useState<"allTime" | "month">("allTime");
    const [showAll, setShowAll] = useState(false);
    const [filter, setFilter] = useState<MatchFilter>("all");

    const setMonth = (value: string) => {
        const next = new URLSearchParams(params);
        next.set("month", value);
        setParams(next, { replace: true });
    };

    const monthOptions = useMemo(() => recentMonths(24).map((m) => ({ value: m, label: monthLabel(m) })), []);
    const bestMonth = useMemo(
        () => (data?.months ?? []).reduce<IMonthPointsRow | null>((best, m) => (!best || m.points > best.points ? m : best), null),
        [data],
    );
    const matches = useMemo(() => {
        const all = data?.matches ?? [];
        if (filter === "month") return all.filter((m) => m.month === month);
        if (filter === "motm") return all.filter((m) => m.motm);
        return all;
    }, [data, filter, month]);
    const medals = [1, 2, 3].map((p) => (data?.awards ?? []).filter((a) => a.position === p).length);

    const page = (body: React.ReactNode) => (
        <ConfigProvider theme={PANEL_THEME}>
            <div className="rk-page">{body}</div>
        </ConfigProvider>
    );

    if (isLoading) {
        return page(
            <div className="rk-panel rk-empty">
                <Spin />
            </div>,
        );
    }
    if (error || !data) {
        return page(<div className="rk-panel rk-empty">{normalizeErrorMessage(error, "This player's points could not be loaded.")}</div>);
    }

    const summary = period === "allTime" ? data.allTime : data.monthSummary;

    return page(
        <>
            <header className="rk-panel rk-head">
                <div className="rk-head__title">
                    <button type="button" className="rk-back" aria-label="Back to the dashboard" onClick={() => navigate("/dashboard")}>
                        <ArrowLeftOutlined />
                    </button>
                    <Face src={photos[data.playerId]} name={data.playerName} size={40} />
                    <div style={{ minWidth: 0 }}>
                        <h1>{data.playerName}</h1>
                        <span className="rk-head__sub">
                            Points by the official rules ·{" "}
                            <button type="button" className="rk-link" onClick={() => navigate(`/players/${data.playerId}`)}>
                                Profile
                            </button>
                        </span>
                    </div>
                </div>
                <div className="rk-head__tools">
                    <Select
                        value={month}
                        options={monthOptions}
                        onChange={setMonth}
                        aria-label="Month"
                        popupMatchSelectWidth={false}
                        variant="borderless"
                        prefix={<CalendarOutlined />}
                    />
                </div>
            </header>

            {/* The headline numbers on lit tiles, then the record as a stat board. */}
            <LitTiles
                className="rk-kpit--4"
                label="Points in numbers"
                tiles={[
                    {
                        icon: <BarsIcon />,
                        tone: "#E2B93B",
                        label: "All-time points",
                        value: data.allTime.points,
                        extra: <RankPill summary={data.allTime} />,
                    },
                    {
                        icon: <CalendarIcon />,
                        tone: "#3D8BFF",
                        label: monthLabel(month),
                        value: data.monthSummary.points,
                        extra: <RankPill summary={data.monthSummary} />,
                    },
                    {
                        icon: <FireFilled />,
                        tone: "#F2763A",
                        ink: "#FF9A5C",
                        label: "Best month",
                        value: bestMonth ? bestMonth.points : 0,
                        extra: <span className="rk-kpit__delta rk-faint">{bestMonth ? monthLabel(bestMonth.month, true) : "No points yet"}</span>,
                    },
                    {
                        icon: <CrownFilled />,
                        tone: "#9B7BFF",
                        ink: "#B9A2FF",
                        label: "Player of the Month",
                        value: data.awards.length,
                        extra: (
                            <span className="rk-kpit__delta rk-faint">
                                {medals.some(Boolean)
                                    ? medals
                                          .map((n, i) => (n ? `${n}× ${PLACE_LABEL[i]}` : null))
                                          .filter(Boolean)
                                          .join(" · ")
                                    : "No podium yet"}
                            </span>
                        ),
                    },
                ]}
            />
            <PlayerStatBoard lines={data.allTime.breakdown} points={data.allTime.points} />

            {/* What the points are made of and how they came: three panels of one height on a wide
                screen, the breakdown beside the sources over the chart on a mid one, stacked on a narrow one. */}
            <div className="rk-insights">
                <section className="rk-panel rk-insights__break" aria-label="Point breakdown">
                    <div className="rk-phead">
                        <h2>Point breakdown</h2>
                        <span className="rk-phead__meta rk-phead__tools">
                            <button type="button" className="rk-link" onClick={() => setShowAll((v) => !v)}>
                                {showAll ? "Hide unused rules" : "Every rule"}
                            </button>
                            <Segmented
                                size="small"
                                value={period}
                                onChange={(v) => setPeriod(v as "allTime" | "month")}
                                options={[
                                    { value: "allTime", label: "All time" },
                                    { value: "month", label: monthLabel(month, true) },
                                ]}
                            />
                        </span>
                    </div>
                    <PointBreakdown lines={summary.breakdown} showAll={showAll} />
                </section>

                <section className="rk-panel rk-insights__trend" aria-label="Points by month">
                    <div className="rk-phead">
                        <h2>Points by month</h2>
                        <span className="rk-phead__meta">Pick a month to open it</span>
                    </div>
                    <MonthlyPointsChart rows={data.months} selected={month} onSelect={setMonth} />
                </section>

                <div className="rk-stack rk-insights__side">
                    <section className="rk-panel" aria-label="Where the points come from">
                        <div className="rk-phead">
                            <h2>Where the points come from</h2>
                            <span className="rk-phead__meta">{period === "allTime" ? "All time" : monthLabel(month)}</span>
                        </div>
                        <PointsShare lines={summary.breakdown} />
                    </section>

                    <section className="rk-panel" aria-label="Player of the Month awards">
                        <div className="rk-phead">
                            <h2>Player of the Month</h2>
                        </div>
                        {data.awards.length === 0 ? (
                            <div className="rk-empty">No podium finish yet.</div>
                        ) : (
                            <ul className="rk-months">
                                {data.awards.map((a) => (
                                    <li key={a.month}>
                                        <button
                                            type="button"
                                            className="rk-month"
                                            onClick={() => navigate(`/dashboard?tab=potm&award=${a.month}`)}
                                        >
                                            <span className="rk-month__top">
                                                <span className="rk-dot" style={{ ["--medal" as string]: MEDAL_COLOR[a.position - 1] }} />
                                                {PLACE_LABEL[a.position - 1]} · {monthLabel(a.month)}
                                            </span>
                                            <span className="rk-month__names">{a.points} points</span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                </div>
            </div>

            {/* Every match, full width, under a title row for each month. */}
            <section className="rk-panel" aria-label="Match by match">
                <div className="rk-phead">
                    <h2>Match by match</h2>
                    <span className="rk-phead__meta">
                        <Segmented
                            size="small"
                            value={filter}
                            onChange={(v) => setFilter(v as MatchFilter)}
                            options={[
                                { value: "all", label: `All (${data.matches.length})` },
                                { value: "month", label: monthLabel(month, true) },
                                { value: "motm", label: "MOTM" },
                            ]}
                        />
                    </span>
                </div>
                <MatchLog
                    matches={matches}
                    emptyText={
                        filter === "motm"
                            ? "No Man of the Match awards yet."
                            : filter === "month"
                              ? `No completed matches in ${monthLabel(month)}.`
                              : "No completed matches yet."
                    }
                    onOpenMatch={(matchId) => navigate(`/fixtures/${matchId}`)}
                />
            </section>
        </>,
    );
}
