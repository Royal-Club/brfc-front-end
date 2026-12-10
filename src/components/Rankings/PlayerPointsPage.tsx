import React, { useMemo, useState } from "react";
import { ConfigProvider, Segmented, Select, Spin } from "antd";
import { ArrowLeftOutlined, CalendarOutlined, StarFilled } from "@ant-design/icons";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useGetPlayerPointsQuery } from "../../state/features/points/pointsSlice";
import { IMatchPointsRow, IMonthPointsRow, IPeriodPointsSummary, IPointBreakdownLine } from "../../state/features/points/pointsTypes";
import usePlayerPhotos from "../../hooks/usePlayerPhotos";
import { getMatchDateParts } from "../../utils/matchTime";
import { normalizeErrorMessage } from "../../utils/normalizeErrorMessage";
import { PANEL_THEME } from "../../theme/panelTheme";
import { Chip, Face } from "./RankingRows";
import { MonthlyPointsChart, PointsShare, StatTiles } from "./PlayerPointsCharts";
import { MEDAL_COLOR, PLACE_LABEL, currentClubMonth, monthLabel, recentMonths, signed } from "./pointsUtils";
import "./Rankings.css";

/** Short names for a match's scoring lines; the result itself is shown by the W/D/L mark. */
const LINE_SHORT: Record<string, string> = {
    CLEAN_SHEET: "CS",
    GOAL: "G",
    ASSIST: "A",
    HAT_TRICK: "Hat-trick",
    PENALTY_SAVE: "Pen save",
    MOTM: "MOTM",
    YELLOW_CARD: "YC",
    RED_CARD: "RC",
    OWN_GOAL: "OG",
};

const tone = (points: number) => (points > 0 ? "pos" : points < 0 ? "neg" : "zero");

const rankText = (summary: IPeriodPointsSummary) =>
    summary.rank ? `${summary.tied ? "Joint " : ""}#${summary.rank} of ${summary.rankedPlayers}` : "Not ranked yet";

function Breakdown({ lines, showAll }: { lines: IPointBreakdownLine[]; showAll: boolean }) {
    const shown = showAll ? lines : lines.filter((l) => l.count !== 0 || l.points !== 0);
    const total = lines.reduce((sum, l) => sum + l.points, 0);
    const individual = lines.filter((l) => l.countsForMotm).reduce((sum, l) => sum + l.points, 0);
    return (
        <table className="rk-break">
            <thead>
                <tr>
                    <th>For</th>
                    <th className="num">Count</th>
                    <th className="num">Each</th>
                    <th className="num">Points</th>
                </tr>
            </thead>
            <tbody>
                {shown.length === 0 ? (
                    <tr>
                        <td colSpan={4} className="zero">
                            No points in this period.
                        </td>
                    </tr>
                ) : (
                    shown.map((line) => (
                        <tr key={line.key}>
                            <td>
                                {line.label}
                                {line.countsForMotm && (
                                    <span className="rk-break__motm" title="Counts towards Man of the Match">
                                        MOTM
                                    </span>
                                )}
                                {line.note && <span className="rk-break__note">{line.note}</span>}
                            </td>
                            <td className="num">{line.count}</td>
                            <td className="num zero">{signed(line.unitPoints)}</td>
                            <td className={`num ${tone(line.points)}`}>{signed(line.points)}</td>
                        </tr>
                    ))
                )}
            </tbody>
            <tfoot>
                <tr>
                    <td colSpan={3}>
                        Total
                        <span className="rk-break__note">Individual points, the Man of the Match basis: {individual}</span>
                    </td>
                    <td className="num rk-gold">{total}</td>
                </tr>
            </tfoot>
        </table>
    );
}

function MatchRow({
    match,
    open,
    onToggle,
    onOpenMatch,
}: {
    match: IMatchPointsRow;
    open: boolean;
    onToggle: () => void;
    onOpenMatch: () => void;
}) {
    const date = getMatchDateParts(match.matchDate);
    const result = match.result === "WIN" ? "W" : match.result === "DRAW" ? "D" : "L";
    const shootout = match.teamPenalties != null && match.opponentPenalties != null;
    const chips = match.breakdown.filter((l) => LINE_SHORT[l.key] && l.count > 0);
    return (
        <li>
            <button type="button" className="rk-mrow" aria-expanded={open} onClick={onToggle}>
                <span className="rk-mrow__date">
                    <b>
                        {date?.day} {date?.month}
                    </b>
                    {date?.year}
                </span>
                <span className="rk-who">
                    <b>
                        <span className={`rk-res rk-res--${match.result}`} aria-label={match.result.toLowerCase()}>
                            {result}
                        </span>
                        {match.teamScore}–{match.opponentScore}
                        {shootout ? ` (${match.teamPenalties}–${match.opponentPenalties} pens)` : ""} vs {match.opponentName ?? "—"}
                        {match.motm && <StarFilled className="rk-motm-star" style={{ marginLeft: 6 }} aria-label="Man of the Match" />}
                    </b>
                    <small>
                        {[match.teamName, match.tournamentName, match.matchOrder ? `Match ${match.matchOrder}` : null]
                            .filter(Boolean)
                            .join(" · ")}
                    </small>
                </span>
                <span className="rk-chips">
                    {chips.map((l) => (
                        <Chip key={l.key} label={LINE_SHORT[l.key]} value={l.key === "MOTM" || l.key === "CLEAN_SHEET" ? "✓" : l.count} />
                    ))}
                </span>
                <span className="rk-val">
                    <b>{match.totalPoints}</b>
                    <small>pts</small>
                </span>
            </button>
            {open && (
                <div className="rk-mrow__more">
                    <Breakdown lines={match.breakdown} showAll={false} />
                    <div className="rk-award__foot" style={{ borderTop: 0, paddingTop: 6 }}>
                        <button type="button" className="rk-link" onClick={onOpenMatch}>
                            Open the match
                        </button>
                    </div>
                </div>
            )}
        </li>
    );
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
    const [openMatch, setOpenMatch] = useState<number | null>(null);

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
                    <button type="button" className="rk-back" aria-label="Back to the rankings" onClick={() => navigate("/rankings")}>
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

            <section className="rk-panel" aria-label="Summary">
                <div className="rk-kpis">
                    <div className="rk-kpi">
                        <small>All-time points</small>
                        <b className="rk-gold">{data.allTime.points}</b>
                        <span>{rankText(data.allTime)}</span>
                    </div>
                    <div className="rk-kpi">
                        <small>{monthLabel(month)}</small>
                        <b>{data.monthSummary.points}</b>
                        <span>{rankText(data.monthSummary)}</span>
                    </div>
                    <div className="rk-kpi">
                        <small>Best month</small>
                        <b>{bestMonth ? bestMonth.points : 0}</b>
                        <span>{bestMonth ? monthLabel(bestMonth.month) : "No points yet"}</span>
                    </div>
                    <div className="rk-kpi">
                        <small>Player of the Month</small>
                        <b>{data.awards.length}</b>
                        <span>
                            {medals.some(Boolean)
                                ? medals
                                      .map((n, i) => (n ? `${n}× ${PLACE_LABEL[i]}` : null))
                                      .filter(Boolean)
                                      .join(" · ")
                                : "No podium yet"}
                        </span>
                    </div>
                </div>
                {/* All-time counts: what the points are made of. */}
                <StatTiles lines={data.allTime.breakdown} />
            </section>

            {/* Breakdown, matches and charts: three columns on a wide screen, stacked on a narrow one. */}
            <div className="rk-pgrid">
                <section className="rk-panel rk-pgrid__break" aria-label="Point breakdown">
                    <div className="rk-phead">
                        <h2>Point breakdown</h2>
                        <span className="rk-phead__meta" style={{ display: "flex", gap: 10, alignItems: "center" }}>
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
                    <Breakdown lines={summary.breakdown} showAll={showAll} />
                </section>

                <section className="rk-panel rk-pgrid__match" aria-label="Match by match">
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
                    {matches.length === 0 ? (
                        <div className="rk-empty">
                            {filter === "motm"
                                ? "No Man of the Match awards yet."
                                : filter === "month"
                                  ? `No completed matches in ${monthLabel(month)}.`
                                  : "No completed matches yet."}
                        </div>
                    ) : (
                        <ul className="rk-months" style={{ padding: 0 }}>
                            {matches.map((m) => (
                                <MatchRow
                                    key={m.matchId}
                                    match={m}
                                    open={openMatch === m.matchId}
                                    onToggle={() => setOpenMatch(openMatch === m.matchId ? null : m.matchId)}
                                    onOpenMatch={() => navigate(`/fixtures/${m.matchId}`)}
                                />
                            ))}
                        </ul>
                    )}
                </section>

                <div className="rk-stack rk-pgrid__side">
                    <section className="rk-panel" aria-label="Points by month">
                        <div className="rk-phead">
                            <h2>Points by month</h2>
                            <span className="rk-phead__meta">Pick a month to open it</span>
                        </div>
                        <MonthlyPointsChart rows={data.months} selected={month} onSelect={setMonth} />
                    </section>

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
                                            onClick={() => navigate(`/rankings?tab=potm&award=${a.month}`)}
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
        </>,
    );
}
