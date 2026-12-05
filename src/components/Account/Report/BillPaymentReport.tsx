import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button, DatePicker, Dropdown, Input, Spin, Typography, message } from "antd";
import type { MenuProps } from "antd";
import {
    DownloadOutlined,
    FileImageOutlined,
    FilePdfOutlined,
    InboxOutlined,
    ReloadOutlined,
    SearchOutlined,
} from "@ant-design/icons";
import dayjs, { Dayjs } from "dayjs";
import { useGetBillPaymentReportQuery } from "../../../state/features/account/billPaymentReportSlice";
import { BillPaymentReportRow } from "../../../interfaces/IBillPaymentReport";
import { fmtMoney } from "../../../utils/acFormat";
import { exportNodeToPng, exportTableToPdf, loadImageAsDataUrl, PdfCell } from "../../../utils/reportExport";
import useIsMobile from "../../../hooks/useIsMobile";
import BillPaymentReportSheet from "./BillPaymentReportSheet";
import clubLogo from "../../../assets/logo.png";
import "../../../theme/clubTable.css";
import "./MonthlyReports.css";

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;

const CLUB_NAME = "BJIT Royal Football Club";

/** Months that have not happened yet hold no payments; the picker stops at the current month. */
const isFutureMonth = (month: Dayjs): boolean => month.isAfter(dayjs(), "month");

interface TableRow extends BillPaymentReportRow {
    key: number;
}

/** A figure for a grid cell: no currency sign and no ".00", which a column of bills does not need. */
const compact = (value: number): string => value.toLocaleString("en-US", { maximumFractionDigits: 2 });

/** Taka sign in front of a figure, a step quieter than the figure itself. */
const Money = ({ value }: { value: number }) => (
    <>
        <span className="mr-cur">৳</span>
        {fmtMoney(value)}
    </>
);

/** A signed amount: the minus goes before the taka sign, where it is read. */
const SignedMoney = ({ value }: { value: number }) => (
    <>
        {value < 0 ? "−" : ""}
        <Money value={Math.abs(value)} />
    </>
);

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function BillPaymentReport() {
    const isMobile = useIsMobile(768);

    // Default to the current month, matching the contribution report — the two are read side by
    // side, so they should open on the same period. Wider ranges are one click away in the presets.
    const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs(), dayjs()]);
    const [search, setSearch] = useState("");
    const [isExporting, setIsExporting] = useState(false);
    const [generatedAt, setGeneratedAt] = useState(() => dayjs().format("D MMM YYYY, h:mm A"));

    const sheetRef = useRef<HTMLDivElement>(null);
    const [messageApi, messageContext] = message.useMessage();

    /** Stamps the sheet with the current time and forces that render to land before capture. */
    const stampGeneratedAt = (): string => {
        const now = dayjs().format("D MMM YYYY, h:mm A");
        flushSync(() => setGeneratedAt(now));
        return now;
    };

    const { data, isFetching, isError, refetch } = useGetBillPaymentReportQuery({
        from: range[0].startOf("month").format("YYYY-MM-DD"),
        to: range[1].startOf("month").format("YYYY-MM-DD"),
    });

    const report = data?.content;
    const months = useMemo(() => report?.months ?? [], [report]);
    const summary = report?.summary;

    const spansYears = useMemo(
        () => new Set(months.map((month) => month.slice(0, 4))).size > 1,
        [months]
    );
    const monthLabel = useCallback(
        (month: string) => dayjs(`${month}-01`).format(spansYears ? "MMM 'YY" : "MMM"),
        [spansYears]
    );

    const rows: TableRow[] = useMemo(() => {
        const term = search.trim().toLowerCase();
        return (report?.rows ?? [])
            .map((row) => ({ ...row, key: row.costTypeId }))
            .filter((row) => !term || row.costTypeName.toLowerCase().includes(term));
    }, [report, search]);

    const monthlyTotals = useMemo(
        () => months.map((month) => rows.reduce((sum, row) => sum + (row.monthlyAmounts[month] ?? 0), 0)),
        [months, rows]
    );
    const totalSpent = useMemo(() => rows.reduce((sum, row) => sum + row.total, 0), [rows]);

    const period = useMemo(() => {
        if (!months.length) return "";
        const first = dayjs(`${months[0]}-01`);
        if (months.length === 1) return first.format("MMMM YYYY");
        return `${first.format("MMM YYYY")} — ${dayjs(`${months[months.length - 1]}-01`).format("MMM YYYY")}`;
    }, [months]);

    const filename = `bill-payment-report-${range[0].format("YYYY-MM")}-to-${range[1].format("YYYY-MM")}`;

    const collected = summary?.totalCollected ?? 0;
    const net = collected - totalSpent;

    const handleRangeChange = (value: unknown) => {
        const picked = value as [Dayjs | null, Dayjs | null] | null;
        if (picked?.[0] && picked?.[1]) {
            setRange([picked[0], picked[1]]);
        }
    };

    const handlePdf = async () => {
        setIsExporting(true);
        try {
            const stamped = stampGeneratedAt();
            const right = { halign: "right" };
            const centre = { halign: "center" };
            const MUTED = [122, 128, 140];

            const body: PdfCell[][] = rows.map((row, index) => [
                { content: index + 1, styles: { ...centre, textColor: MUTED } },
                { content: row.costTypeName, styles: { fontStyle: "bold" } },
                ...months.map((month) => {
                    const amount = row.monthlyAmounts[month];
                    if (amount === undefined) {
                        return { content: "—", styles: { ...centre, textColor: MUTED } };
                    }
                    const count = row.monthlyPaymentCounts?.[month] ?? 1;
                    // Parenthesised rather than a superscript: jsPDF's built-in Helvetica only
                    // carries superscript two and three, so a fourth payment would render as junk.
                    return {
                        content: count > 1 ? `${fmtMoney(amount)} (${count})` : fmtMoney(amount),
                        styles: right,
                    };
                }),
                { content: fmtMoney(row.total), styles: { ...right, fontStyle: "bold" } },
                { content: `${row.sharePercent.toFixed(1)}%`, styles: { ...right, textColor: MUTED } },
            ]);

            await exportTableToPdf({
                brandName: CLUB_NAME,
                brandLogo: await loadImageAsDataUrl(clubLogo),
                title: "Bill Payment Report",
                meta: [
                    { label: "Period", value: period },
                    { label: "Generated", value: stamped },
                ],
                summaryLine:
                    `Collected ${fmtMoney(collected)}  ·  Spent ${fmtMoney(totalSpent)}  ·  ` +
                    `Net ${fmtMoney(net)}  ·  ${rows.length} cost types  ·  ${summary?.paymentCount ?? 0} payments`,
                head: ["#", "Cost type", ...months.map(monthLabel), "Total", "Share"],
                body,
                foot: rows.length
                    ? [
                          [
                              { content: `Total (${rows.length} cost types)`, colSpan: 2 },
                              ...monthlyTotals.map((total) => ({
                                  content: total > 0 ? fmtMoney(total) : "—",
                                  styles: right,
                              })),
                              { content: fmtMoney(totalSpent), styles: right },
                              { content: "100%", styles: right },
                          ],
                      ]
                    : undefined,
                filename,
                orientation: "landscape",
                columnStyles: {
                    0: { cellWidth: 28, halign: "center" },
                    1: { cellWidth: 140, halign: "left" },
                },
                note:
                    "A figure followed by (n) is made up of n separate payments. " +
                    "Payments are grouped by the month they were paid; collections by the month they were for.",
            });
            messageApi.success("PDF downloaded.");
        } catch (error) {
            messageApi.error("Could not build the PDF. Please try again.");
        } finally {
            setIsExporting(false);
        }
    };

    const handlePng = async () => {
        if (!sheetRef.current) return;
        setIsExporting(true);
        try {
            stampGeneratedAt();
            await exportNodeToPng(sheetRef.current, filename, "#FFFFFF");
            messageApi.success("Image downloaded.");
        } catch (error) {
            messageApi.error("Could not build the image. Please try again.");
        } finally {
            setIsExporting(false);
        }
    };

    const downloadMenu: MenuProps = {
        items: [
            { key: "pdf", label: "Download as PDF", icon: <FilePdfOutlined /> },
            { key: "png", label: "Download as PNG", icon: <FileImageOutlined /> },
        ],
        onClick: ({ key }) => {
            if (key === "pdf") handlePdf();
            if (key === "png") handlePng();
        },
    };

    // The summary describes the whole period. The search only narrows the lists below, so looking
    // up one cost type never changes what the club collected, spent or kept.
    const allRows = useMemo(() => report?.rows ?? [], [report]);
    const periodSpent = useMemo(() => allRows.reduce((sum, row) => sum + row.total, 0), [allRows]);
    const periodNet = collected - periodSpent;
    const paymentCount = summary?.paymentCount ?? allRows.reduce((sum, row) => sum + row.paymentCount, 0);
    const biggest = allRows.reduce<BillPaymentReportRow | null>(
        (top, row) => (!top || row.total > top.total ? row : top),
        null
    );

    const hasGrid = months.length > 1 && rows.length > 0;
    const maxRowTotal = rows.reduce((max, row) => Math.max(max, row.total), 0);
    const maxCell = rows.reduce(
        (max, row) => Math.max(max, ...Object.values(row.monthlyAmounts)),
        0
    );

    // The month grid opens on the latest months; the older ones are a swipe to the left.
    const matrixRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const matrix = matrixRef.current;
        if (hasGrid && matrix) matrix.scrollLeft = matrix.scrollWidth;
    }, [hasGrid, months]);

    const longMonth = (month: string) => dayjs(`${month}-01`).format("MMMM YYYY");
    const isSearching = Boolean(search.trim());
    const shownLine = isSearching
        ? `${rows.length} of ${plural(allRows.length, "cost type", "cost types")}`
        : plural(allRows.length, "cost type", "cost types");

    // How much of what came in went out again.
    const spentRatio = collected > 0 ? periodSpent / collected : null;
    const spentLine =
        spentRatio === null
            ? periodSpent > 0
                ? "Nothing was collected for these months"
                : "Nothing collected or spent yet"
            : spentRatio > 1
              ? `Spent ${Math.round((spentRatio - 1) * 100)}% more than came in`
              : `Spent ${Math.round(spentRatio * 100)}% of what came in`;

    const stats = [
        {
            label: "Collected",
            value: <Money value={collected} />,
            tone: "",
            hint: "dues for these months",
        },
        {
            label: "Spent",
            value: <Money value={periodSpent} />,
            tone: "mr-gold",
            hint: plural(paymentCount, "payment", "payments"),
        },
        {
            label: "Net",
            value: <SignedMoney value={periodNet} />,
            tone: periodNet < 0 ? "mr-neg" : "mr-pos",
            hint: periodNet < 0 ? "more spent than collected" : "kept from the period",
        },
        {
            label: "Biggest cost",
            value: biggest ? biggest.costTypeName : "—",
            tone: "",
            hint: biggest ? `${biggest.sharePercent.toFixed(1)}% of spending` : "nothing spent",
        },
    ];

    const header = (
        <>
            <div className="brfc-page-header mr-header">
                <div>
                    <Title level={2} style={{ margin: 0, lineHeight: 1.1, fontSize: isMobile ? 22 : undefined }}>
                        Bill Payment Report
                    </Title>
                    <Text type="secondary">What the club spent, by cost type and month.</Text>
                </div>
                <div className="mr-actions">
                    <Button icon={<ReloadOutlined />} onClick={() => refetch()} loading={isFetching}>
                        Refresh
                    </Button>
                    <Dropdown menu={downloadMenu} disabled={isFetching || !rows.length}>
                        <Button type="primary" icon={<DownloadOutlined />} loading={isExporting}>
                            Download
                        </Button>
                    </Dropdown>
                </div>
            </div>
            <div className="brfc-gold-divider" />
        </>
    );

    if (isError) {
        return (
            <div className="brfc-page" style={{ padding: isMobile ? "12px 0" : "4px 0" }}>
                {header}
                <section className="mr-panel">
                    <div className="mr-empty">
                        <span className="mr-empty__icon">
                            <InboxOutlined />
                        </span>
                        Failed to load the bill payment report.
                        <Button onClick={() => refetch()}>Retry</Button>
                    </div>
                </section>
            </div>
        );
    }

    const note = (
        <div className="mr-note">
            {hasGrid && "A figure marked ×n is n separate payments added together. "}
            Spending is grouped by the month it was paid; collections by the month they were for.
        </div>
    );

    return (
        <div className="brfc-page" style={{ padding: isMobile ? "12px 0" : "4px 0" }}>
            {messageContext}
            {header}

            {/* The document that gets downloaded, rendered off-screen at a fixed width. */}
            <div
                ref={sheetRef}
                aria-hidden
                style={{ position: "absolute", left: -100000, top: 0, pointerEvents: "none" }}
            >
                <BillPaymentReportSheet
                    logo={clubLogo}
                    clubName={CLUB_NAME}
                    months={months}
                    monthLabel={monthLabel}
                    rows={rows}
                    summary={summary}
                    period={period}
                    generatedAt={generatedAt}
                />
            </div>

            {/* Filters */}
            <section className="mr-panel mr-filters">
                <div className="mr-filters__row">
                    <div className="mr-field">
                        <span className="mr-label">Month range</span>
                        <RangePicker
                            picker="month"
                            value={range}
                            onChange={handleRangeChange}
                            disabledDate={isFutureMonth}
                            allowClear={false}
                            inputReadOnly={isMobile}
                            classNames={{ popup: { root: "brfc-range-popup" } }}
                            presets={[
                                { label: "This month", value: [dayjs(), dayjs()] },
                                { label: "This year", value: [dayjs().startOf("year"), dayjs()] },
                                { label: "Last 6 months", value: [dayjs().subtract(5, "month"), dayjs()] },
                                { label: "Last 12 months", value: [dayjs().subtract(11, "month"), dayjs()] },
                                {
                                    label: "Last year",
                                    value: [
                                        dayjs().subtract(1, "year").startOf("year"),
                                        dayjs().subtract(1, "year").endOf("year"),
                                    ],
                                },
                            ]}
                        />
                    </div>
                    <div className="mr-field">
                        <span className="mr-label">Find a cost type</span>
                        <Input
                            allowClear
                            placeholder="Cost type"
                            prefix={<SearchOutlined style={{ opacity: 0.5 }} />}
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                        />
                    </div>
                </div>
            </section>

            {/* The period as a statement: in, out, kept */}
            <section className="mr-panel">
                <div className="mr-stats">
                    {stats.map((stat) => (
                        <div key={stat.label} className="mr-stat">
                            <div className="mr-stat__label">{stat.label}</div>
                            <div className={`mr-stat__value ${stat.tone}`} title={typeof stat.value === "string" ? stat.value : undefined}>
                                {stat.value}
                            </div>
                            <div className="mr-stat__hint">{stat.hint}</div>
                        </div>
                    ))}
                </div>
                <div className="mr-meter">
                    <div className="mr-meter__top">
                        <span>
                            <b>{spentLine}</b>
                        </span>
                        <span>
                            <Money value={periodSpent} /> of <Money value={collected} />
                        </span>
                    </div>
                    <div className="mr-meter__bar" role="img" aria-label={spentLine}>
                        {(periodSpent > 0 || collected > 0) && (
                            <span
                                className={`mr-meter__seg ${
                                    spentRatio === null || spentRatio > 1 ? "mr-meter__seg--over" : "mr-meter__seg--spent"
                                }`}
                                style={{
                                    width: `${spentRatio === null ? (periodSpent > 0 ? 100 : 0) : Math.min(spentRatio, 1) * 100}%`,
                                }}
                            />
                        )}
                    </div>
                </div>
            </section>

            {/* Where the money went */}
            <section className="mr-panel">
                <header className="mr-section__head">
                    <div>
                        <div className="mr-kicker">Where it went</div>
                        <div className="mr-sub">
                            {period} · {shownLine}
                        </div>
                    </div>
                </header>

                <Spin spinning={isFetching}>
                    {rows.length ? (
                        <>
                            <ul className="mr-share">
                                {rows.map((row, index) => (
                                    <li key={row.key} className="mr-share__row">
                                        <div className="mr-share__name">
                                            <span className="mr-share__rank">{index + 1}</span>
                                            <div style={{ minWidth: 0 }}>
                                                <div className="mr-share__title" title={row.costTypeName}>
                                                    {row.costTypeName}
                                                </div>
                                                <div className="mr-share__sub">
                                                    {plural(row.paymentCount, "payment", "payments")}
                                                </div>
                                            </div>
                                        </div>
                                        {/* Drawn against the biggest cost type rather than the
                                            whole, so the gaps between them show. */}
                                        <div className="mr-share__bar" aria-hidden>
                                            <span style={{ width: `${maxRowTotal ? (row.total / maxRowTotal) * 100 : 0}%` }} />
                                        </div>
                                        <div className="mr-share__amount">
                                            <Money value={row.total} />
                                        </div>
                                        <div className="mr-share__pct">{row.sharePercent.toFixed(1)}%</div>
                                    </li>
                                ))}
                            </ul>
                            <div className="mr-share__foot">
                                <span className="mr-share__foot-label">
                                    {isSearching ? `Total (${rows.length} shown)` : "Total spent"}
                                </span>
                                <span className="mr-share__foot-value">
                                    <Money value={totalSpent} />
                                </span>
                            </div>
                        </>
                    ) : (
                        <div className="mr-empty">
                            <span className="mr-empty__icon">
                                <InboxOutlined />
                            </span>
                            {isFetching
                                ? "Loading the report…"
                                : isSearching
                                  ? "No cost type matches that search"
                                  : "No bills were paid in this period"}
                        </div>
                    )}
                </Spin>

                {!hasGrid && rows.length > 0 && note}
            </section>

            {/* Month by month, once there is more than one month to compare */}
            {hasGrid && (
                <section className="mr-panel">
                    <header className="mr-section__head">
                        <div>
                            <div className="mr-kicker">Month by month</div>
                            <div className="mr-sub">{period}</div>
                        </div>
                        <div className="mr-legend">
                            <span className="mr-legend__key">
                                <i
                                    className="mr-legend__swatch"
                                    style={{ background: "linear-gradient(90deg, rgba(198,161,91,0.12), rgba(198,161,91,0.5))", width: 34 }}
                                />
                                Deeper gold, more spent
                            </span>
                        </div>
                    </header>

                    <div className="mr-matrix" ref={matrixRef}>
                        <table className="mr-grid">
                            <thead>
                                <tr>
                                    <th scope="col" className="mr-grid__name">
                                        Cost type
                                    </th>
                                    {months.map((month) => (
                                        <th key={month} scope="col">
                                            {monthLabel(month)}
                                        </th>
                                    ))}
                                    <th scope="col" className="mr-grid__wide mr-grid__end mr-grid__end--edge mr-grid__num">
                                        Total
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((row) => (
                                    <tr key={row.key}>
                                        <th scope="row" className="mr-grid__name">
                                            <div className="mr-grid__text">
                                                <span className="mr-grid__label" title={row.costTypeName}>
                                                    {row.costTypeName}
                                                </span>
                                                <span className="mr-grid__meta">
                                                    <Money value={row.total} /> · {row.sharePercent.toFixed(1)}%
                                                </span>
                                            </div>
                                        </th>
                                        {months.map((month) => {
                                            const amount = row.monthlyAmounts[month];
                                            if (amount === undefined) {
                                                return (
                                                    <td key={month}>
                                                        <span className="mr-cell mr-cell--none">—</span>
                                                    </td>
                                                );
                                            }
                                            const count = row.monthlyPaymentCounts?.[month] ?? 1;
                                            const depth = maxCell ? amount / maxCell : 0;
                                            return (
                                                <td key={month}>
                                                    <span
                                                        className="mr-cell mr-cell--spend"
                                                        style={{ background: `rgba(198, 161, 91, ${(0.1 + depth * 0.42).toFixed(3)})` }}
                                                        title={`${row.costTypeName}, ${longMonth(month)}: ৳${fmtMoney(amount)}${
                                                            count > 1 ? ` in ${count} payments` : ""
                                                        }`}
                                                    >
                                                        {compact(amount)}
                                                        {/* Silence means one payment: the marker is
                                                            the only hint a figure is several added up. */}
                                                        {count > 1 && <span className="mr-cell__count">×{count}</span>}
                                                    </span>
                                                </td>
                                            );
                                        })}
                                        <td className="mr-grid__wide mr-grid__end mr-grid__end--edge mr-grid__num mr-grid__total">
                                            <Money value={row.total} />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot>
                                <tr>
                                    <th scope="row" className="mr-grid__name">
                                        <div className="mr-grid__text">
                                            <span>Total ({rows.length})</span>
                                            <span className="mr-grid__meta">
                                                <Money value={totalSpent} />
                                            </span>
                                        </div>
                                    </th>
                                    {monthlyTotals.map((total, index) => (
                                        <td key={months[index]}>{total > 0 ? compact(total) : "—"}</td>
                                    ))}
                                    <td className="mr-grid__wide mr-grid__end mr-grid__end--edge mr-grid__num">
                                        <Money value={totalSpent} />
                                    </td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>

                    {note}
                </section>
            )}
        </div>
    );
}

export default BillPaymentReport;
