import React, { ReactNode, useMemo, useState } from "react";
import { Button, ConfigProvider, Modal, Select, Spin, message } from "antd";
import {
    CalendarOutlined,
    CrownOutlined,
    DashboardOutlined,
    FlagOutlined,
    QuestionCircleOutlined,
    ReloadOutlined,
    SafetyOutlined,
    StarOutlined,
    UserOutlined,
} from "@ant-design/icons";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import {
    useGetAwardQuery,
    useGetAwardsQuery,
    useGetRankingsQuery,
    useRecalculateAllPointsMutation,
} from "../../state/features/points/pointsSlice";
import { IMonthlyAward } from "../../state/features/points/pointsTypes";
import { selectLoginInfo } from "../../state/slices/loginInfoSlice";
import usePlayerPhotos from "../../hooks/usePlayerPhotos";
import { canConductMatches, isAdmin } from "../../utils/roleUtils";
import { normalizeErrorMessage } from "../../utils/normalizeErrorMessage";
import { PANEL_THEME } from "../../theme/panelTheme";
import AwardAdminPanel from "./AwardAdminPanel";
import MotmPendingList from "./MotmPendingList";
import PointRulesModal from "./PointRulesModal";
import PotmHero, { heroPodium } from "./PotmHero";
import RankTable from "./RankTable";
import RankingRows, { AwardStatus } from "./RankingRows";
import RankingsNav from "./RankingsNav";
import RankingsOverview, { Board } from "./RankingsOverview";
import { BallIcon, BootIcon } from "./SportIcons";
import { CATEGORIES, MEDAL_COLOR, RankingCategory, currentClubMonth, monthLabel, rankFor, recentMonths } from "./pointsUtils";
import "./Rankings.css";

type Tab = RankingCategory | "potm";

/**
 * Each view: its full title (the page's heading and its panel's), its short name on the bar's switch,
 * which is how one moves between them, and its icon. In the switch's order.
 */
const VIEWS: Record<Tab, { title: string; nav: string; icon: ReactNode }> = {
    points: { title: "Rankings overview", nav: "Overview", icon: <DashboardOutlined /> },
    potm: { title: "Player of the Month", nav: "Player of the Month", icon: <CrownOutlined /> },
    motm: { title: "MOTM leaderboard", nav: "MOTM", icon: <StarOutlined /> },
    goals: { title: "Top goal scorers", nav: "Goals", icon: <BallIcon /> },
    assists: { title: "Top assist providers", nav: "Assists", icon: <BootIcon /> },
    keepers: { title: "Best goalkeepers", nav: "Keepers", icon: <SafetyOutlined /> },
    fairplay: { title: "Fair play ranking", nav: "Fair play", icon: <FlagOutlined /> },
};

const ALL_TIME = "all";
/** Fair play only ranks players who have played enough to have avoided cards. */
const FAIR_PLAY_MIN = { allTime: 5, month: 2 };

const isMonth = (value: string | null): value is string => !!value && /^\d{4}-\d{2}$/.test(value);

/** The award months, newest first, each with its three names. */
function AwardArchive({
    awards,
    selected,
    onSelect,
    showStatus,
}: {
    awards: IMonthlyAward[];
    selected: string | null;
    onSelect: (month: string) => void;
    showStatus: boolean;
}) {
    return (
        <section className="rk-panel rk-glass rk-archive" aria-label="Award archive">
            <div className="rk-phead">
                <h2>Award archive</h2>
                <span className="rk-phead__meta">
                    {awards.length} {awards.length === 1 ? "month" : "months"}
                </span>
            </div>
            {awards.length === 0 ? (
                <div className="rk-empty">No awards yet.</div>
            ) : (
                <ul className="rk-months">
                    {awards.map((award) => (
                        <li key={award.month}>
                            <button
                                type="button"
                                className={`rk-month${selected === award.month ? " is-on" : ""}`}
                                aria-current={selected === award.month ? "true" : undefined}
                                onClick={() => onSelect(award.month)}
                            >
                                <span className="rk-month__top">
                                    {monthLabel(award.month)}
                                    {showStatus && award.status !== "PUBLISHED" && <AwardStatus status={award.status} />}
                                </span>
                                <span className="rk-month__names">
                                    {award.podium.slice(0, 3).map((r) => (
                                        <span key={r.position}>
                                            <span className="rk-dot" style={{ ["--medal" as string]: MEDAL_COLOR[r.position - 1] }} />
                                            {r.playerName}
                                        </span>
                                    ))}
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}

export default function RankingsPage() {
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const loginInfo = useSelector(selectLoginInfo);
    const roles = loginInfo.roles || [];
    const admin = isAdmin(roles);
    const runsMatches = canConductMatches(roles);
    const meId = Number(loginInfo.userId) || undefined;
    const photos = usePlayerPhotos();
    const [rulesOpen, setRulesOpen] = useState(false);

    const askedTab = params.get("tab") as Tab | null;
    const tab: Tab = askedTab && Object.prototype.hasOwnProperty.call(VIEWS, askedTab) ? askedTab : "points";
    const askedPeriod = params.get("period");
    const month = isMonth(askedPeriod) ? askedPeriod : null;

    const setParam = (key: string, value: string | null) => {
        const next = new URLSearchParams(params);
        if (value === null) next.delete(key);
        else next.set(key, value);
        setParams(next, { replace: true });
    };

    // The overview fetches its own: the month on stage, the month before and all time.
    const { data: rankings, isFetching: rankingsLoading } = useGetRankingsQuery({ month }, { skip: tab === "potm" || tab === "points" });
    const { data: awards = [], isLoading: awardsLoading } = useGetAwardsQuery();
    const [recalculateAll, { isLoading: recalculating }] = useRecalculateAllPointsMutation();

    // The award on show: the one asked for, else the latest published, else (for admins) the latest at all.
    const published = awards.filter((a) => a.status === "PUBLISHED");
    const askedAward = params.get("award");
    const awardMonth =
        (isMonth(askedAward) && awards.some((a) => a.month === askedAward) ? askedAward : null) ??
        published[0]?.month ??
        awards[0]?.month ??
        null;
    const { data: fetchedAward, isFetching: awardLoading } = useGetAwardQuery(
        { month: awardMonth ?? "" },
        { skip: tab !== "potm" || !awardMonth },
    );
    // The award just asked for; the one before it stays out of sight while it loads.
    const award = fetchedAward && fetchedAward.month === awardMonth ? fetchedAward : null;
    const latestPublished = published[0] ?? null;

    const category = CATEGORIES.find((c) => c.key === tab) ?? CATEGORIES[0];
    const minMatches = month ? FAIR_PLAY_MIN.month : FAIR_PLAY_MIN.allTime;
    const ranked = useMemo(() => (rankings ? rankFor(category, rankings.rows, minMatches) : []), [rankings, category, minMatches]);
    const mine = ranked.find((r) => r.row.playerId === meId);

    const openTab = (key: Tab, awardFor?: string) => {
        const next = new URLSearchParams(params);
        if (key === "points") next.delete("tab");
        else next.set("tab", key);
        if (awardFor) next.set("award", awardFor);
        setParams(next, { replace: true });
        window.scrollTo({ top: 0 });
    };

    // The overview is about one month: the running one unless another is picked.
    const focusMonth = month ?? currentClubMonth();
    const askedBoard = params.get("board");
    const board: Board = askedBoard === "month" || askedBoard === "season" ? askedBoard : "all";

    const openPlayer = (playerId: number, forMonth: string | null = month) =>
        navigate(`/rankings/players/${playerId}${forMonth ? `?month=${forMonth}` : ""}`);

    const periodLabel = month ? monthLabel(month) : "All time";
    const monthOptions = useMemo(
        () => [
            { value: ALL_TIME, label: "All time" },
            ...recentMonths(24).map((m, i) => ({ value: m, label: i === 0 ? `${monthLabel(m)} (now)` : monthLabel(m) })),
        ],
        [],
    );
    // The overview always has a month on stage, so it offers months only.
    const overviewOptions = useMemo(() => monthOptions.filter((o) => o.value !== ALL_TIME), [monthOptions]);

    const confirmRecalculateAll = () =>
        Modal.confirm({
            title: "Recalculate every match?",
            content:
                "Points are rebuilt from each completed match's recorded statistics. Man of the Match picks made by hand " +
                "stay while they still apply. Published monthly awards do not change until they are recalculated.",
            okText: "Recalculate",
            onOk: async () => {
                try {
                    const result = await recalculateAll().unwrap();
                    message.success(
                        `${result.matches} ${result.matches === 1 ? "match" : "matches"} recalculated` +
                            (result.failed ? `, ${result.failed} failed (see the server log)` : ""),
                    );
                } catch (error) {
                    message.error(normalizeErrorMessage(error, "Could not recalculate the points"));
                }
            },
        });

    // An admin sees the months waiting on them counted on the Player of the Month tab.
    const undecidedMonths = admin ? awards.filter((a) => a.status === "NEEDS_DECISION").length : 0;
    const navViews = (Object.keys(VIEWS) as Tab[]).map((key) => ({
        key,
        label: VIEWS[key].nav,
        icon: VIEWS[key].icon,
        ...(key === "potm" && undecidedMonths
            ? { count: undecidedMonths, countLabel: `${undecidedMonths} ${undecidedMonths === 1 ? "month needs" : "months need"} a decision` }
            : {}),
    }));
    // A leaderboard's own heading says what it counts.
    const categoryMeta = `${periodLabel} · ${
        rankings
            ? `${ranked.length} ${ranked.length === 1 ? "player" : "players"} · ${rankings.matchesCounted} ${rankings.matchesCounted === 1 ? "match" : "matches"}`
            : "…"
    } · official point rules`;

    const latestAwardMini = latestPublished && (
        <section className="rk-panel" aria-label="Latest Player of the Month">
            <div className="rk-phead">
                <h2>Player of the Month</h2>
                <span className="rk-phead__meta">{monthLabel(latestPublished.month)}</span>
            </div>
            <RankingRows
                category={CATEGORIES[0]}
                rows={latestPublished.podium.slice(0, 3).map((row) => ({ row, rank: row.position, tied: false }))}
                photos={photos}
                meId={meId}
                onOpen={(id) => openPlayer(id, latestPublished.month)}
                compact
            />
            <div className="rk-award__foot">
                <button
                    type="button"
                    className="rk-link"
                    onClick={() => {
                        const next = new URLSearchParams(params);
                        next.set("tab", "potm");
                        next.set("award", latestPublished.month);
                        setParams(next, { replace: true });
                    }}
                >
                    See the award
                </button>
            </div>
        </section>
    );

    return (
        <ConfigProvider theme={PANEL_THEME}>
            <div className="rk-page">
                {/* One bar: the page's views on the left, its tools on the right. The sidebar says
                    where one is; the bar says which view. */}
                <header className="rk-panel rk-head rk-head--nav">
                    <h1 className="rk-sr">{VIEWS[tab].title}</h1>
                    <RankingsNav views={navViews} current={tab} onOpen={(key) => openTab(key)} />
                    <div className="rk-head__tools">
                        {tab !== "potm" && (
                            <Select
                                value={tab === "points" ? focusMonth : (month ?? ALL_TIME)}
                                options={tab === "points" ? overviewOptions : monthOptions}
                                onChange={(value: string) =>
                                    setParam(
                                        "period",
                                        value === ALL_TIME || (tab === "points" && value === currentClubMonth()) ? null : value,
                                    )
                                }
                                aria-label="Period"
                                popupMatchSelectWidth={false}
                                variant="borderless"
                                prefix={<CalendarOutlined />}
                                className="rk-pill-select"
                            />
                        )}
                        {/* For whoever runs matches: ties waiting for a Man of the Match pick, while there are any. */}
                        {runsMatches && <MotmPendingList onOpen={(matchId) => navigate(`/fixtures/${matchId}`)} />}
                        <Button className="rk-tool" icon={<QuestionCircleOutlined />} onClick={() => setRulesOpen(true)}>
                            How points work
                        </Button>
                        {meId && (
                            <Button className="rk-tool rk-tool--gold" icon={<UserOutlined />} onClick={() => openPlayer(meId)}>
                                My points
                            </Button>
                        )}
                        {/* An admin's tool, set apart from everyone's. */}
                        {admin && (
                            <span className="rk-head__admin">
                                <Button className="rk-tool" icon={<ReloadOutlined />} loading={recalculating} onClick={confirmRecalculateAll}>
                                    Recalculate all
                                </Button>
                            </span>
                        )}
                    </div>
                </header>

                {tab === "points" ? (
                    <RankingsOverview
                        month={focusMonth}
                        board={board}
                        onBoard={(b) => setParam("board", b === "all" ? null : b)}
                        awards={awards}
                        photos={photos}
                        meId={meId}
                        onPlayer={(id, forMonth) => openPlayer(id, forMonth ?? null)}
                        onMatch={(matchId) => navigate(`/fixtures/${matchId}`)}
                        onTab={openTab}
                    />
                ) : tab === "potm" ? (
                    <>
                        {awardsLoading || (awardLoading && !award) ? (
                            <div className="rk-panel rk-empty">
                                <Spin />
                            </div>
                        ) : award ? (
                            <>
                                {/* The month's stage, with the other months beside it to pick from. */}
                                <PotmHero
                                    podium={heroPodium(
                                        award.month,
                                        award,
                                        [...award.podium].sort((a, b) => a.position - b.position),
                                        award.matchesCounted,
                                        false,
                                    )}
                                    photos={photos}
                                    onPlayer={(id) => openPlayer(id, award.month)}
                                    ribbon
                                    aside={
                                        <AwardArchive
                                            awards={admin ? awards : published}
                                            selected={awardMonth}
                                            showStatus={admin}
                                            onSelect={(m) => setParam("award", m)}
                                        />
                                    }
                                    footer={admin && award.status !== "PUBLISHED" ? <AwardStatus status={award.status} /> : null}
                                />
                                <section className="rk-panel" aria-label={`Ranking, ${monthLabel(award.month)}`}>
                                    <div className="rk-phead">
                                        <h2>Full ranking</h2>
                                        <span className="rk-phead__meta">
                                            {monthLabel(award.month)} · {award.rankings.length}{" "}
                                            {award.rankings.length === 1 ? "player" : "players"} · {award.matchesCounted}{" "}
                                            {award.matchesCounted === 1 ? "match" : "matches"}
                                        </span>
                                    </div>
                                    <RankTable
                                        category={CATEGORIES[0]}
                                        rows={award.rankings.map((row) => ({ row, rank: row.rank, tied: row.tied }))}
                                        photos={photos}
                                        meId={meId}
                                        onOpen={(id) => openPlayer(id, award.month)}
                                        limit={10}
                                    />
                                </section>
                            </>
                        ) : (
                            <div className="rk-panel rk-empty">
                                No Player of the Month yet. The first award is announced once a month with matches ends.{" "}
                                <button type="button" className="rk-link" onClick={() => openTab("points")}>
                                    See the race so far
                                </button>
                            </div>
                        )}
                        {admin && (
                            <AwardAdminPanel
                                awards={awards}
                                photos={photos}
                                onView={(m) => {
                                    setParam("award", m);
                                    window.scrollTo({ top: 0, behavior: "smooth" });
                                }}
                            />
                        )}
                    </>
                ) : (
                    <div className="rk-split">
                        <section className="rk-panel" aria-label={`${VIEWS[tab].title}, ${periodLabel}`}>
                            <div className="rk-phead">
                                <span className="rk-gold rk-phead__icon" aria-hidden>
                                    {VIEWS[tab].icon}
                                </span>
                                <h2>{VIEWS[tab].title}</h2>
                                <span className="rk-phead__meta">{categoryMeta}</span>
                            </div>
                            {category.note && <p className="rk-note">{category.note(minMatches)}</p>}
                            {rankingsLoading && !rankings ? (
                                <div className="rk-empty">
                                    <Spin />
                                </div>
                            ) : ranked.length === 0 ? (
                                <div className="rk-empty">
                                    {category.empty}
                                    {month && (
                                        <>
                                            {" "}
                                            <button type="button" className="rk-link" onClick={() => setParam("period", null)}>
                                                See all time
                                            </button>
                                        </>
                                    )}
                                </div>
                            ) : (
                                <RankTable category={category} rows={ranked} photos={photos} meId={meId} onOpen={openPlayer} />
                            )}
                        </section>
                        <div className="rk-stack">
                            {meId && (
                                <section className="rk-panel" aria-label="Your standing">
                                    <div className="rk-phead">
                                        <h2>You</h2>
                                        <span className="rk-phead__meta">{periodLabel}</span>
                                    </div>
                                    {mine ? (
                                        <RankingRows category={category} rows={[mine]} photos={photos} onOpen={openPlayer} compact />
                                    ) : (
                                        <p className="rk-note" style={{ paddingBottom: 10 }}>
                                            You are not in this list {month ? "this month" : "yet"}.
                                        </p>
                                    )}
                                    <div className="rk-award__foot">
                                        <button type="button" className="rk-link" onClick={() => openPlayer(meId)}>
                                            Your points, match by match
                                        </button>
                                    </div>
                                </section>
                            )}
                            {latestAwardMini}
                        </div>
                    </div>
                )}

                <PointRulesModal open={rulesOpen} onClose={() => setRulesOpen(false)} />
            </div>
        </ConfigProvider>
    );
}
