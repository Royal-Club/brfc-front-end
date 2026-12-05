import { useMemo, useState } from "react";
import { Avatar, Row, Col, Typography, Tag, Tooltip, Empty, Spin, theme } from "antd";
import {
    DollarOutlined,
    MinusCircleOutlined,
    WalletOutlined,
    RiseOutlined,
    FallOutlined,
    WarningOutlined,
    CheckCircleOutlined,
} from "@ant-design/icons";
import { Bar } from "react-chartjs-2";
import {
    Chart as ChartJS,
    CategoryScale,
    LinearScale,
    BarElement,
    Tooltip as ChartTooltip,
    Legend as ChartLegend,
} from "chart.js";
import type { TooltipItem } from "chart.js";
import dayjs from "dayjs";
import AntTitle from "antd/es/typography/Title";
import { useGetAccountSummaryQuery } from "../../../state/features/account/accountSummarySlice";
import { useGetContributionReportQuery } from "../../../state/features/account/contributionReportSlice";
import { useGetBillPaymentReportQuery } from "../../../state/features/account/billPaymentReportSlice";
import { useGetCashPositionQuery } from "../../../state/features/account/cashPositionSlice";
import { useGetPlayersQuery } from "../../../state/features/player/playerSlice";
import { toAbsolutePlayerPhotoUrl } from "../../../utils/playerPhotoUtils";
import { CashHolderRow } from "../../../interfaces/ICashPosition";
import AnalyticsCard from "../../Dashboard/AnalyticsCard";
import { fmtMoney } from "../../../utils/acFormat";
import { defaultersFor, totalsByMonth } from "../../../utils/financialHealth";
import useIsMobile from "../../../hooks/useIsMobile";
import { club, kicker } from "../../../theme/clubTheme";
import { initialsOf } from "../../Tournaments/squadUtils";
import "../../../theme/clubTable.css";
import "./ClubFinancialHealth.css";

// Chart.js v3+ ships nothing registered by default — without this the trend chart throws
// "category is not a registered scale" whenever it is the first chart mounted on the page.
ChartJS.register(CategoryScale, LinearScale, BarElement, ChartTooltip, ChartLegend);

const { Text } = Typography;

/** How far back the trend chart and this-month figures look. A full year, so the shape covers a
 *  whole season rather than part of one, and every month can be compared against the same month
 *  last time round. */
const TREND_MONTHS = 12;

/** The club's own green and red, the same pair the amount styles use, so money reads alike. */
const POSITIVE = club.pitch;
const NEGATIVE = "#E0736B";

/** How many unpaid players a stacked (phone or tablet) layout shows before "Show all". */
const UNPAID_PREVIEW = 6;

/** Axis figures in thousands, so the scale stays readable at a glance. */
const compactAmount = (value: number): string => {
    const amount = Number(value) || 0;
    return Math.abs(amount) >= 1000 ? `${Math.round(amount / 1000)}k` : `${amount}`;
};

function LegendKey({ color, label }: { color: string; label: string }) {
    return (
        <span className="fh-legend__key">
            <i className="fh-legend__swatch" style={{ background: color }} />
            {label}
        </span>
    );
}

/** The player's photo, or their initials when they have none or it fails to load. */
const PersonAvatar = ({ name, photo, size }: { name: string | null; photo?: string; size: number }) => (
    <Avatar className="fh-avatar" size={size} src={photo} alt="" aria-hidden>
        {name ? initialsOf(name) : "?"}
    </Avatar>
);

/** Taka sign in front of a figure, a step quieter than the figure itself. */
const Money = ({ value }: { value: number }) => (
    <>
        <span className="fh-currency">৳</span>
        {fmtMoney(value)}
    </>
);

function ClubFinancialHealth() {
    const { token } = theme.useToken();
    const isMobile = useIsMobile(768);
    // One column instead of two. Kept in step with the 1200px media query in the stylesheet.
    const isStacked = useIsMobile(1199);
    const [showAllUnpaid, setShowAllUnpaid] = useState(false);

    const to = useMemo(() => dayjs().format("YYYY-MM-DD"), []);
    const from = useMemo(
        () => dayjs().subtract(TREND_MONTHS - 1, "month").format("YYYY-MM-DD"),
        []
    );
    const currentMonthKey = useMemo(() => dayjs().format("YYYY-MM"), []);
    const currentMonthLabel = useMemo(() => dayjs().format("MMM YYYY"), []);

    const { data: summaryData, isLoading: isSummaryLoading } = useGetAccountSummaryQuery();
    const { data: contributionData, isFetching: isContributionLoading } =
        useGetContributionReportQuery({ from, to, activeOnly: true });
    const { data: billPaymentData, isFetching: isBillPaymentLoading } =
        useGetBillPaymentReportQuery({ from, to });
    const { data: cashPositionData, isFetching: isCashPositionLoading } = useGetCashPositionQuery();
    // Neither report carries photos; the players list does, keyed by the same player id as a cash
    // holder's holderId and a contribution row's playerId.
    const { data: playersData } = useGetPlayersQuery();
    const photoById = useMemo(() => {
        const map: Record<number, string> = {};
        playersData?.content?.forEach((player) => {
            const src = toAbsolutePlayerPhotoUrl(player.photoUrl);
            if (src) map[player.id] = src;
        });
        return map;
    }, [playersData]);

    const cashTotal = cashPositionData?.content?.total ?? 0;
    // Largest first, as the table used to sort them.
    const cashRows = useMemo(
        () => [...(cashPositionData?.content?.holders ?? [])].sort((a, b) => b.balance - a.balance),
        [cashPositionData]
    );

    const summary = summaryData?.content;
    const contribution = contributionData?.content;
    const billPayment = billPaymentData?.content;

    const isTrendLoading = isContributionLoading || isBillPaymentLoading;

    // Both reports were asked for the same range, so their month axes should agree; fall back to
    // whichever answered first so the chart still has labels while the other is still loading.
    const months = useMemo(
        () => contribution?.months ?? billPayment?.months ?? [],
        [contribution, billPayment]
    );
    // A rolling year holds each month exactly once, so the name alone is unambiguous and a year
    // suffix would only crowd twelve labels. The range itself is named in the page header.
    const monthLabel = (month: string) => dayjs(`${month}-01`).format("MMM");

    const collectedByMonth = useMemo(
        () => totalsByMonth(contribution?.rows, contribution?.months),
        [contribution]
    );

    const spentByMonth = useMemo(
        () => totalsByMonth(billPayment?.rows, billPayment?.months),
        [billPayment]
    );

    // Note on wording: this figure is the sum of *player contributions*, which is not necessarily
    // every taka the club took in that month. The labels below say "Contributions" rather than
    // "Collected" so the page never implies a total it isn't measuring.
    const thisMonthCollected = collectedByMonth[currentMonthKey] ?? 0;
    const thisMonthSpent = spentByMonth[currentMonthKey] ?? 0;
    const thisMonthNet = thisMonthCollected - thisMonthSpent;

    // A player counts as a defaulter for the month only when nothing covers it and no pause
    // excuses it — exactly the rule the contribution report itself uses for `unpaidMonths`.
    const defaulters = useMemo(
        () => defaultersFor(contribution?.rows, currentMonthKey),
        [contribution, currentMonthKey]
    );

    // Everyone else is either covered for the month or excused by a pause; the two are told apart
    // so "paid" never counts someone who is merely on hold.
    const squadSize = contribution?.rows?.length ?? 0;
    const onHoldCount = useMemo(
        () => (contribution?.rows ?? []).filter((row) => row?.onHoldMonths?.includes(currentMonthKey)).length,
        [contribution, currentMonthKey]
    );
    const paidCount = Math.max(0, squadSize - defaulters.length - onHoldCount);
    const paidPercent = squadSize ? Math.round((paidCount / squadSize) * 100) : 0;

    const visibleDefaulters =
        isStacked && !showAllUnpaid ? defaulters.slice(0, UNPAID_PREVIEW) : defaulters;

    const period = useMemo(() => {
        if (!months.length) return "";
        const first = dayjs(`${months[0]}-01`);
        const last = dayjs(`${months[months.length - 1]}-01`);
        return `${first.format("MMM YYYY")} — ${last.format("MMM YYYY")}`;
    }, [months]);

    const chartData = {
        labels: months.map(monthLabel),
        datasets: [
            {
                label: "Contributions",
                data: months.map((m) => collectedByMonth[m] ?? 0),
                backgroundColor: POSITIVE,
                borderRadius: isMobile ? 3 : 5,
                maxBarThickness: 26,
            },
            {
                label: "Spent",
                data: months.map((m) => spentByMonth[m] ?? 0),
                backgroundColor: NEGATIVE,
                borderRadius: isMobile ? 3 : 5,
                maxBarThickness: 26,
            },
        ],
    };

    const chartOptions = {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 2 } },
        // Pairs sit close together and months apart, so each month reads as one unit. A phone has
        // little width to spare, so the gaps between months shrink there.
        categoryPercentage: isMobile ? 0.78 : 0.68,
        barPercentage: 0.9,
        plugins: {
            // Drawn in the section header instead, which gives the bars the height back.
            legend: { display: false },
            tooltip: {
                backgroundColor: "rgba(14, 24, 48, 0.96)",
                borderColor: club.panelBorder,
                borderWidth: 1,
                cornerRadius: 8,
                padding: 10,
                titleColor: club.textPrimary,
                bodyColor: club.textMuted,
                titleFont: { size: 12, weight: 700 as const },
                bodyFont: { size: 12 },
                boxWidth: 8,
                boxHeight: 8,
                boxPadding: 4,
                callbacks: {
                    label: (item: TooltipItem<"bar">) =>
                        ` ${item.dataset.label}: ${fmtMoney(item.parsed.y)}`,
                },
            },
        },
        scales: {
            x: {
                grid: { display: false },
                border: { display: false },
                ticks: {
                    color: "rgba(245, 247, 250, 0.58)",
                    font: { size: isMobile ? 10 : 11, weight: 600 as const },
                    // Never drop a month to make the axis fit: a year with gaps in it misreads as a
                    // year with no activity in those months. On a phone the labels are set small
                    // enough to sit level; tilted, twelve of them looked like a jumble.
                    autoSkip: false,
                    maxRotation: isMobile ? 0 : 45,
                    minRotation: 0,
                    padding: isMobile ? 2 : 3,
                },
            },
            y: {
                beginAtZero: true,
                // Horizontal rules only. Vertical ones add clutter without helping comparison.
                grid: { color: "rgba(255, 255, 255, 0.06)" },
                border: { display: false },
                ticks: {
                    color: "rgba(245, 247, 250, 0.45)",
                    font: { size: isMobile ? 10 : 11 },
                    maxTicksLimit: 5,
                    padding: isMobile ? 4 : 6,
                    callback: (value: string | number) => compactAmount(Number(value)),
                },
            },
        },
    };

    const renderHolder = (row: CashHolderRow) => {
        const share = cashTotal > 0 && row.balance > 0 ? (row.balance / cashTotal) * 100 : 0;
        const valueClass = [
            "fh-holder__value",
            row.negative ? "is-negative" : row.balance === 0 ? "is-zero" : "",
        ]
            .filter(Boolean)
            .join(" ");

        return (
            <li key={row.accountId} className="fh-holder">
                <PersonAvatar
                    name={row.holderName}
                    photo={row.holderId != null ? photoById[row.holderId] : undefined}
                    size={38}
                />
                <div className="fh-holder__who">
                    <div className="fh-holder__name">
                        {row.holderName ?? (
                            // An account with money and nobody answerable for it is the thing worth seeing.
                            <Tag color="warning" style={{ marginInlineEnd: 0 }}>Unassigned</Tag>
                        )}
                    </div>
                    <div className="fh-holder__acct">
                        {row.accountName} · <span className="fh-holder__code">{row.accountCode}</span>
                    </div>
                </div>
                <div className="fh-holder__bar" aria-hidden>
                    <div className="club-meter">
                        <div className="club-meter__fill" style={{ width: `${share}%` }} />
                    </div>
                </div>
                <div className="fh-holder__amount">
                    {row.negative ? (
                        <Tooltip title="More was paid out of this account than was recorded into it. Cash in hand cannot really be negative.">
                            <span className={valueClass}>
                                <WarningOutlined /> <Money value={row.balance} />
                            </span>
                        </Tooltip>
                    ) : (
                        <span className={valueClass}>
                            <Money value={row.balance} />
                        </span>
                    )}
                    <span className="fh-holder__share">{Math.round(share)}% of cash</span>
                </div>
            </li>
        );
    };

    return (
        <div className="brfc-page" style={{ padding: isMobile ? "12px 0" : "4px 0" }}>
            <div className="brfc-page-header">
                <AntTitle level={2} style={{ margin: 0, lineHeight: 1.1, fontSize: isMobile ? 22 : undefined }}>
                    Financial Health
                </AntTitle>
                <Text type="secondary">Current condition at a glance · {period}</Text>
            </div>
            <div className="brfc-gold-divider" />

            {/* All-time position. Below 1200px the cards turn compact (icon beside the figure, about
                half the height) and sit two up with the headline figure underneath at full width:
                three abreast beside the sidebar they were too narrow, and the taka sign wrapped onto
                a line of its own. A phone stacks them. */}
            <div style={{ ...kicker, color: club.gold, margin: "18px 0 10px" }}>Overall position</div>
            {isSummaryLoading ? (
                <Spin />
            ) : (
                <Row gutter={[16, isMobile ? 12 : 16]}>
                    <Col xs={24} sm={12} xl={8}>
                        <AnalyticsCard
                            compact={isStacked}
                            title="Total Collections"
                            value={summary?.totalCollection || 0}
                            accentColor={token.colorSuccess}
                            icon={<DollarOutlined />}
                        />
                    </Col>
                    <Col xs={24} sm={12} xl={8}>
                        <AnalyticsCard
                            compact={isStacked}
                            title="Total Expenses"
                            value={summary?.totalExpense || 0}
                            accentColor={token.colorError}
                            icon={<MinusCircleOutlined />}
                        />
                    </Col>
                    <Col xs={24} xl={8}>
                        <AnalyticsCard
                            compact={isStacked}
                            title="Account Balance"
                            value={summary?.currentBalance || 0}
                            accentColor={token.colorPrimary}
                            icon={<WalletOutlined />}
                        />
                    </Col>
                </Row>
            )}

            {/* This month */}
            <div style={{ ...kicker, color: club.gold, margin: "26px 0 10px" }}>
                This month ({dayjs().format("MMMM YYYY")})
            </div>
            {isTrendLoading ? (
                <Spin />
            ) : (
                <Row gutter={[16, isMobile ? 12 : 16]}>
                    <Col xs={24} sm={12} xl={8}>
                        <AnalyticsCard
                            compact={isStacked}
                            title="Contributions"
                            value={thisMonthCollected}
                            accentColor={token.colorSuccess}
                            icon={<RiseOutlined />}
                        />
                    </Col>
                    <Col xs={24} sm={12} xl={8}>
                        <AnalyticsCard
                            compact={isStacked}
                            title="Spent"
                            value={thisMonthSpent}
                            accentColor={token.colorError}
                            icon={<FallOutlined />}
                        />
                    </Col>
                    <Col xs={24} xl={8}>
                        <AnalyticsCard
                            compact={isStacked}
                            title="Net"
                            value={thisMonthNet}
                            accentColor={thisMonthNet >= 0 ? token.colorSuccess : token.colorError}
                            icon={<WalletOutlined />}
                        />
                    </Col>
                </Row>
            )}

            {/* Cash holders, trend and who still owes. Two columns on wide screens, cash above the
                trend on the left and the unpaid list matching their height on the right; one column
                otherwise. Layout lives in ClubFinancialHealth.css. */}
            <div className="fh-grid">
                {/* Who is holding the club's cash */}
                <section className="fh-panel fh-cash">
                    <header className="fh-panel__head">
                        <div>
                            <div className="fh-kicker">
                                <WalletOutlined /> Cash in hand
                            </div>
                            <div className="fh-sub">Who is holding the club's cash</div>
                        </div>
                        {cashRows.length > 0 && (
                            <div className="fh-cash__total">
                                <span className="fh-cash__total-label">Total cash</span>
                                <span className="fh-cash__total-value">
                                    <Money value={cashTotal} />
                                </span>
                            </div>
                        )}
                    </header>

                    {isCashPositionLoading && !cashRows.length ? (
                        <div className="fh-centred">
                            <Spin />
                        </div>
                    ) : cashRows.length ? (
                        <ul className="fh-cash__list">{cashRows.map(renderHolder)}</ul>
                    ) : (
                        <div className="fh-centred">
                            <Empty
                                image={Empty.PRESENTED_IMAGE_SIMPLE}
                                description={<span style={{ color: club.textMuted }}>No cash accounts yet</span>}
                            />
                        </div>
                    )}
                </section>

                {/* Trend */}
                <section className="fh-panel fh-trend">
                    <header className="fh-panel__head">
                        <div>
                            <div className="fh-kicker">Contributions vs spending</div>
                            <div className="fh-sub">Last {months.length || TREND_MONTHS} months</div>
                        </div>
                        {/* Legend lives here rather than inside the canvas, which frees the height
                            for the bars themselves. */}
                        <div className="fh-legend">
                            <LegendKey color={POSITIVE} label="Contributions" />
                            <LegendKey color={NEGATIVE} label="Spent" />
                        </div>
                    </header>

                    <div className="fh-trend__chart">
                        {isTrendLoading ? (
                            <div className="fh-centred">
                                <Spin />
                            </div>
                        ) : months.length ? (
                            <Bar data={chartData} options={chartOptions} />
                        ) : (
                            <div className="fh-centred">
                                <Empty
                                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                                    description={<span style={{ color: club.textMuted }}>No data for this period</span>}
                                />
                            </div>
                        )}
                    </div>
                </section>

                {/* Who still owes for the month running now */}
                <section className="fh-panel fh-unpaid">
                    <header className="fh-panel__head">
                        <div>
                            <div className="fh-kicker">
                                <WarningOutlined /> Unpaid
                            </div>
                            <div className="fh-sub">{currentMonthLabel}</div>
                        </div>
                        {defaulters.length > 0 && <span className="fh-count">{defaulters.length}</span>}
                    </header>

                    {!isContributionLoading && squadSize > 0 && (
                        <div className="fh-unpaid__progress">
                            <div className="club-meter">
                                <div
                                    className="club-meter__fill"
                                    style={{ width: `${paidPercent}%`, background: POSITIVE }}
                                />
                            </div>
                            <span className="fh-unpaid__progress-text">
                                <b>{paidCount}</b> of {squadSize} paid
                                {onHoldCount > 0 && <> · {onHoldCount} on hold</>}
                            </span>
                        </div>
                    )}

                    <div className="fh-unpaid__list">
                        <div className="fh-unpaid__scroll">
                            {isContributionLoading ? (
                                <div className="fh-centred">
                                    <Spin />
                                </div>
                            ) : defaulters.length ? (
                                visibleDefaulters.map((player) => (
                                    <div key={player.playerId} className="fh-debtor">
                                        <PersonAvatar
                                            name={player.playerName}
                                            photo={photoById[player.playerId]}
                                            size={30}
                                        />
                                        <span className="fh-debtor__name">{player.playerName}</span>
                                        <span className="brfc-status brfc-status--gold">
                                            <i className="brfc-status__dot" />
                                            Due
                                        </span>
                                    </div>
                                ))
                            ) : (
                                <div className="fh-centred">
                                    <CheckCircleOutlined style={{ fontSize: 22, color: POSITIVE }} />
                                    <span>Everyone has paid for {currentMonthLabel}</span>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Stacked, a long list would push everything after it a screen or two down, so
                        it opens on the first few. */}
                    {isStacked && defaulters.length > UNPAID_PREVIEW && (
                        <button
                            type="button"
                            className="fh-more"
                            onClick={() => setShowAllUnpaid((open) => !open)}
                            aria-expanded={showAllUnpaid}
                        >
                            {showAllUnpaid ? "Show fewer" : `Show all ${defaulters.length}`}
                        </button>
                    )}
                </section>
            </div>
        </div>
    );
}

export default ClubFinancialHealth;
