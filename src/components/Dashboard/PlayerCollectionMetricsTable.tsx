import React, { useEffect, useMemo, useState } from "react";
import { Skeleton, Tooltip } from "antd";
import {
    AppstoreOutlined,
    BarChartOutlined,
    CaretDownOutlined,
    CaretUpOutlined,
    CheckOutlined,
    TableOutlined,
    TeamOutlined,
    UserAddOutlined,
    UserDeleteOutlined,
} from "@ant-design/icons";
import { useGetPlayerCollectionMetricsQuery } from "../../state/features/account/playerCollectionMetricsSlice";
import { PlayerMetric } from "../../interfaces/IPlayerCollectionMetrics";
import usePlayerPhotos from "../../hooks/usePlayerPhotos";
import PlayerCollectionMobileView from "./PlayerCollectionMobileView";
import ContributionAvatar from "./ContributionAvatar";
import {
    CellState,
    ContributionCell,
    MONTHS,
    MONTHS_LONG,
    buildRows,
    cellTitle,
    shortAmount,
    taka,
    usualAmount,
} from "./contributionModel";
import styles from "./PlayerCollectionMetricsTable.module.css";

type FilterType = "all" | "active" | "inactive";
/** A column: the player name, the year total, or a month number (1-12). */
type SortKey = "name" | "total" | number;

/** Among players who paid nothing that month, Due comes first: the ones to chase. */
const STATE_RANK: Record<CellState, number> = { due: 0, none: 1, hold: 2, future: 3, paid: 4 };
interface SortState {
    key: SortKey;
    dir: "asc" | "desc";
}

interface PlayerCollectionMetricsProps {
    selectedYear?: number;
    onYearChange?: (year: number) => void;
    className?: string;
    /** Kept for callers; the panel is navy in both themes, like the finance cards above it. */
    isDarkMode?: boolean;
}

const FILTERS: { key: FilterType; label: string; icon: React.ReactNode }[] = [
    { key: "all", label: "All", icon: <TeamOutlined /> },
    { key: "active", label: "Active", icon: <UserAddOutlined /> },
    { key: "inactive", label: "Inactive", icon: <UserDeleteOutlined /> },
];

// ─── Pieces ─────────────────────────────────────────────────────────────────

/** One month for one player: a tick for the usual fee, the amount when it differs. */
const MonthPill: React.FC<{ cell: ContributionCell; usual: number | null }> = ({ cell, usual }) => {
    switch (cell.state) {
        case "paid":
            return (
                <span className={`${styles.pill} ${styles.pillPaid}`}>
                    {cell.amount === usual ? <CheckOutlined /> : shortAmount(cell.amount)}
                </span>
            );
        case "due":
            return (
                <span className={`${styles.pill} ${styles.pillDue}`}>
                    <span className={styles.pulse} />
                    Due
                </span>
            );
        case "hold":
            return <span className={`${styles.pill} ${styles.pillHold}`}>Hold</span>;
        case "future":
            return null;
        default:
            return <span className={styles.dash} />;
    }
};

interface Kpi {
    key: string;
    label: string;
    value: React.ReactNode;
    sub: React.ReactNode;
    tone: "green" | "blue" | "amber" | "gold";
    bar?: number;
    onClick?: () => void;
    active?: boolean;
}

const KpiTile: React.FC<{ kpi: Kpi }> = ({ kpi }) => {
    const body = (
        <>
            <span className={styles.kpiLabel}>{kpi.label}</span>
            <span className={styles.kpiValue}>{kpi.value}</span>
            {kpi.bar !== undefined && (
                <span className={styles.kpiBar}>
                    <span className={styles.kpiBarFill} style={{ width: `${Math.round(kpi.bar * 100)}%` }} />
                </span>
            )}
            <span className={styles.kpiSub}>{kpi.sub}</span>
        </>
    );
    const className = `${styles.kpi} ${styles[`kpi_${kpi.tone}`]}${kpi.active ? ` ${styles.kpiActive}` : ""}`;
    return kpi.onClick ? (
        <button type="button" className={`${className} ${styles.kpiButton}`} onClick={kpi.onClick} aria-pressed={kpi.active}>
            {body}
        </button>
    ) : (
        <div className={className}>{body}</div>
    );
};

// ─── Section ────────────────────────────────────────────────────────────────

const PlayerCollectionMetrics: React.FC<PlayerCollectionMetricsProps> = ({
    selectedYear: propSelectedYear,
    onYearChange,
    className,
}) => {
    const [internalSelectedYear, setInternalSelectedYear] = useState<number | null>(null);
    const [filter, setFilter] = useState<FilterType>("active");
    const [sort, setSort] = useState<SortState | null>(null);
    const [dueOnly, setDueOnly] = useState(false);
    const [isMobile, setIsMobile] = useState(() => window.innerWidth <= 768);
    const [mobileView, setMobileView] = useState<"cards" | "table">("cards");

    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;

    const selectedYear = propSelectedYear || internalSelectedYear;
    const isCurrentYear = selectedYear === currentYear;

    const { data, isLoading } = useGetPlayerCollectionMetricsQuery(
        selectedYear ? { year: selectedYear } : undefined
    );
    const photoById = usePlayerPhotos();

    const metrics: PlayerMetric[] = useMemo(() => data?.content?.metrics || [], [data]);
    const years: number[] = useMemo(() => [...(data?.content?.years || [])].sort((a, b) => b - a), [data]);

    // Open on the latest year the data has.
    useEffect(() => {
        if (!selectedYear && years.length > 0) {
            if (propSelectedYear === undefined) setInternalSelectedYear(years[0]);
            else onYearChange?.(years[0]);
        }
    }, [years, selectedYear, propSelectedYear, onYearChange]);

    useEffect(() => {
        const onResize = () => setIsMobile(window.innerWidth <= 768);
        window.addEventListener("resize", onResize);
        return () => window.removeEventListener("resize", onResize);
    }, []);

    // "Due" only exists in the current year; leaving it would hide everyone in a past one.
    useEffect(() => {
        if (!isCurrentYear) setDueOnly(false);
    }, [isCurrentYear]);

    const handleYearChange = (year: number) => {
        if (propSelectedYear === undefined) setInternalSelectedYear(year);
        onYearChange?.(year);
    };

    const rows = useMemo(() => {
        const filtered = metrics.filter((p) =>
            filter === "all" ? true : filter === "active" ? p.active : !p.active
        );
        return buildRows(filtered, selectedYear, { year: currentYear, month: currentMonth }, photoById);
    }, [metrics, filter, selectedYear, currentYear, currentMonth, photoById]);

    const usual = useMemo(() => usualAmount(rows), [rows]);

    const visibleRows = useMemo(() => {
        const list = dueOnly ? rows.filter((r) => r.dueNow) : [...rows];
        if (sort) {
            const sign = sort.dir === "asc" ? 1 : -1;
            const { key } = sort;
            list.sort((a, b) => {
                if (key === "name") return sign * a.name.localeCompare(b.name);
                if (key === "total") return sign * (a.total - b.total) || a.name.localeCompare(b.name);
                const ca = a.cells[key - 1];
                const cb = b.cells[key - 1];
                const diff = ca.amount - cb.amount || STATE_RANK[ca.state] - STATE_RANK[cb.state];
                return sign * diff || a.name.localeCompare(b.name);
            });
        }
        return list;
    }, [rows, dueOnly, sort]);

    const monthTotals = useMemo(
        () =>
            MONTHS.map((_, i) => ({
                amount: visibleRows.reduce((sum, r) => sum + r.cells[i].amount, 0),
                paid: visibleRows.filter((r) => r.cells[i].state === "paid").length,
            })),
        [visibleRows]
    );
    const grandTotal = monthTotals.reduce((sum, m) => sum + m.amount, 0);

    const kpis: Kpi[] = useMemo(() => {
        const yearTotal = rows.reduce((sum, r) => sum + r.total, 0);
        const byMonth = MONTHS.map((_, i) => rows.reduce((sum, r) => sum + r.cells[i].amount, 0));
        const monthsWithMoney = byMonth.filter((m) => m > 0).length;

        if (isCurrentYear) {
            const i = currentMonth - 1;
            const paidNow = rows.filter((r) => r.cells[i].state === "paid");
            const dueNow = rows.filter((r) => r.dueNow);
            const expected = paidNow.length + dueNow.length;
            return [
                {
                    key: "collected",
                    label: `Collected in ${MONTHS_LONG[i]}`,
                    value: <>৳ {taka(byMonth[i])}</>,
                    sub: `${paidNow.length} ${paidNow.length === 1 ? "player" : "players"} paid`,
                    tone: "green",
                },
                {
                    key: "paid",
                    label: "Paid this month",
                    value: (
                        <>
                            {paidNow.length}
                            <small> / {expected}</small>
                        </>
                    ),
                    bar: expected ? paidNow.length / expected : 0,
                    sub: expected ? `${Math.round((paidNow.length / expected) * 100)}% have paid` : "Nobody owes this month",
                    tone: "blue",
                },
                {
                    key: "due",
                    label: "Due now",
                    value: dueNow.length,
                    sub: !dueNow.length ? "Everyone has paid" : dueOnly ? "Showing them · tap to show all" : "Tap to see who",
                    tone: "amber",
                    onClick: dueNow.length || dueOnly ? () => setDueOnly((v) => !v) : undefined,
                    active: dueOnly,
                },
            ];
        }

        // The year's total is the grid's bottom-right cell, so it gets no tile of its own.
        const best = byMonth.reduce((bi, m, i) => (m > byMonth[bi] ? i : bi), 0);
        const contributors = rows.filter((r) => r.total > 0).length;
        return [
            {
                key: "contributors",
                label: "Players who paid",
                value: contributors,
                sub: `of ${rows.length} listed`,
                tone: "blue",
            },
            {
                key: "average",
                label: "Monthly average",
                value: <>৳ {taka(monthsWithMoney ? Math.round(yearTotal / monthsWithMoney) : 0)}</>,
                sub: "across months with collections",
                tone: "green",
            },
            {
                key: "best",
                label: "Best month",
                value: byMonth[best] > 0 ? MONTHS_LONG[best] : "—",
                sub: byMonth[best] > 0 ? `৳ ${taka(byMonth[best])}` : "No collections",
                tone: "amber",
            },
        ];
    }, [rows, isCurrentYear, currentMonth, dueOnly]);

    const toggleSort = (key: SortKey) =>
        setSort((s) => {
            // Totals start highest first. Names start A-Z, and months lowest first, so one click on
            // a month brings whoever has not paid it to the top. A third click clears the sort.
            const first = key === "total" ? "desc" : "asc";
            if (!s || s.key !== key) return { key, dir: first };
            if (s.dir === first) return { key, dir: first === "asc" ? "desc" : "asc" };
            return null;
        });

    const sortIcon = (key: SortKey) =>
        sort?.key === key ? (
            sort.dir === "asc" ? <CaretUpOutlined /> : <CaretDownOutlined />
        ) : (
            <span className={styles.sortIdle}>
                <CaretUpOutlined />
                <CaretDownOutlined />
            </span>
        );

    const ariaSort = (key: SortKey) =>
        sort?.key === key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined;

    const nowIndex = isCurrentYear ? currentMonth - 1 : -1;

    const grid = (
        <div className={styles.scroll}>
            <table className={styles.grid}>
                <thead>
                    <tr>
                        <th className={styles.thPlayer} aria-sort={ariaSort("name")}>
                            <button type="button" className={styles.sortBtn} onClick={() => toggleSort("name")}>
                                Player {sortIcon("name")}
                            </button>
                        </th>
                        {MONTHS.map((m, i) => (
                            <th
                                key={m}
                                aria-sort={ariaSort(i + 1)}
                                className={`${styles.thMonth}${i === nowIndex ? ` ${styles.isNow}` : ""}${
                                    nowIndex >= 0 && i > nowIndex ? ` ${styles.isFuture}` : ""
                                }${sort?.key === i + 1 ? ` ${styles.isSorted}` : ""}`}
                            >
                                <button
                                    type="button"
                                    className={`${styles.sortBtn} ${styles.monthSort}`}
                                    onClick={() => toggleSort(i + 1)}
                                    title={`Sort by ${MONTHS_LONG[i]}`}
                                >
                                    <span className={styles.monthHead}>
                                        {m}
                                        {sortIcon(i + 1)}
                                    </span>
                                    {i === nowIndex && <span className={styles.nowTag}>Now</span>}
                                </button>
                            </th>
                        ))}
                        <th className={styles.thTotal} aria-sort={ariaSort("total")}>
                            <button type="button" className={styles.sortBtn} onClick={() => toggleSort("total")}>
                                Total {sortIcon("total")}
                            </button>
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {visibleRows.map((row) => (
                        <tr key={row.id} className={row.active ? undefined : styles.rowInactive}>
                            <td className={styles.tdPlayer}>
                                <div className={styles.player}>
                                    <ContributionAvatar row={row} size={30} />
                                    <div className={styles.playerText}>
                                        <span className={styles.playerName} title={row.name}>
                                            {row.name}
                                        </span>
                                        <span className={styles.playerSub}>
                                            {!row.active && <span className={styles.inactiveTag}>Inactive</span>}
                                            {row.paidMonths
                                                ? `${row.paidMonths} ${row.paidMonths === 1 ? "month" : "months"} paid`
                                                : "No payments yet"}
                                        </span>
                                    </div>
                                </div>
                            </td>
                            {row.cells.map((cell, i) => (
                                <td
                                    key={cell.month}
                                    className={`${styles.tdMonth}${i === nowIndex ? ` ${styles.isNow}` : ""}${
                                        cell.state === "future" ? ` ${styles.isFuture}` : ""
                                    }`}
                                >
                                    {cell.state === "future" ? null : (
                                        <Tooltip title={cellTitle(cell, selectedYear)} mouseEnterDelay={0.25}>
                                            <span className={styles.cellHit}>
                                                <MonthPill cell={cell} usual={usual} />
                                            </span>
                                        </Tooltip>
                                    )}
                                </td>
                            ))}
                            <td className={styles.tdTotal}>
                                <span className={styles.totalValue}>
                                    {row.total ? <>৳ {taka(row.total)}</> : "—"}
                                </span>
                            </td>
                        </tr>
                    ))}
                </tbody>
                <tfoot>
                    <tr>
                        <td className={styles.tdPlayer}>
                            <span className={styles.footLabel}>
                                Total · {visibleRows.length} {visibleRows.length === 1 ? "player" : "players"}
                            </span>
                        </td>
                        {monthTotals.map((m, i) => (
                            <td key={MONTHS[i]} className={`${styles.tdMonth}${i === nowIndex ? ` ${styles.isNow}` : ""}`}>
                                {m.amount > 0 ? (
                                    <span className={styles.footMonth}>
                                        {taka(m.amount)}
                                        <small>{m.paid} paid</small>
                                    </span>
                                ) : (
                                    <span className={styles.dash} />
                                )}
                            </td>
                        ))}
                        <td className={styles.tdTotal}>
                            <span className={styles.footGrand}>৳ {taka(grandTotal)}</span>
                        </td>
                    </tr>
                </tfoot>
            </table>
        </div>
    );

    return (
        <section className={`${styles.panel}${className ? ` ${className}` : ""}`}>
            {/* Toolbar */}
            <div className={styles.head}>
                <div className={styles.titleWrap}>
                    <span className={styles.titleBar} />
                    <BarChartOutlined className={styles.titleIcon} />
                    <h3 className={styles.title}>Monthly Contributions</h3>
                    <span className={styles.count}>{visibleRows.length}</span>
                </div>
                <div className={styles.controls}>
                    <div className={styles.segment} role="radiogroup" aria-label="Year">
                        {years.map((y) => (
                            <button
                                key={y}
                                type="button"
                                role="radio"
                                aria-checked={selectedYear === y}
                                className={`${styles.segBtn}${selectedYear === y ? ` ${styles.segActive}` : ""}`}
                                onClick={() => handleYearChange(y)}
                                disabled={isLoading}
                            >
                                {y}
                            </button>
                        ))}
                    </div>
                    <div className={styles.segment} role="radiogroup" aria-label="Players">
                        {FILTERS.map((f) => (
                            <button
                                key={f.key}
                                type="button"
                                role="radio"
                                aria-checked={filter === f.key}
                                className={`${styles.segBtn}${filter === f.key ? ` ${styles.segActive}` : ""}`}
                                onClick={() => setFilter(f.key)}
                                disabled={isLoading}
                            >
                                {f.icon}
                                {f.label}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {isLoading ? (
                <div className={styles.loading}>
                    <Skeleton active paragraph={{ rows: 8 }} />
                </div>
            ) : (
                <>
                    <div className={styles.kpis}>
                        {kpis.map((k) => (
                            <KpiTile key={k.key} kpi={k} />
                        ))}
                    </div>

                    {isMobile && (
                        <div className={styles.viewBar}>
                            <div className={styles.segment} role="radiogroup" aria-label="View">
                                {([
                                    ["cards", "Cards", <AppstoreOutlined key="c" />],
                                    ["table", "Table", <TableOutlined key="t" />],
                                ] as const).map(([key, label, icon]) => (
                                    <button
                                        key={key}
                                        type="button"
                                        role="radio"
                                        aria-checked={mobileView === key}
                                        className={`${styles.segBtn}${mobileView === key ? ` ${styles.segActive}` : ""}`}
                                        onClick={() => setMobileView(key)}
                                    >
                                        {icon}
                                        {label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {visibleRows.length === 0 ? (
                        <div className={styles.empty}>No players match this filter.</div>
                    ) : isMobile && mobileView === "cards" ? (
                        <PlayerCollectionMobileView
                            rows={visibleRows}
                            year={selectedYear}
                            nowIndex={nowIndex}
                            usual={usual}
                        />
                    ) : (
                        grid
                    )}

                    <div className={styles.legend}>
                        <span className={styles.legendItem}>
                            <span className={`${styles.pill} ${styles.pillPaid} ${styles.pillMini}`}>
                                <CheckOutlined />
                            </span>
                            Paid{usual ? ` ৳${taka(usual)}` : ""}
                        </span>
                        <span className={styles.legendItem}>
                            <span className={`${styles.pill} ${styles.pillPaid} ${styles.pillMini}`}>500</span>
                            Other amount
                        </span>
                        <span className={styles.legendItem}>
                            <span className={`${styles.pill} ${styles.pillDue} ${styles.pillMini}`}>Due</span>
                            Not paid this month
                        </span>
                        <span className={styles.legendItem}>
                            <span className={`${styles.pill} ${styles.pillHold} ${styles.pillMini}`}>Hold</span>
                            Paused, nothing owed
                        </span>
                        <span className={styles.legendItem}>
                            <span className={styles.dash} />
                            Nothing paid
                        </span>
                    </div>
                </>
            )}
        </section>
    );
};

export default PlayerCollectionMetrics;
