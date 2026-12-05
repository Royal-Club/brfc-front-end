import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Avatar, Button, DatePicker, Dropdown, Input, Spin, Tooltip, Typography, message } from "antd";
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
import { useGetContributionReportQuery } from "../../../state/features/account/contributionReportSlice";
import { useGetPlayersQuery } from "../../../state/features/player/playerSlice";
import { ContributionReportRow } from "../../../interfaces/IContributionReport";
import { fmtMoney } from "../../../utils/acFormat";
import { toAbsolutePlayerPhotoUrl } from "../../../utils/playerPhotoUtils";
import { exportNodeToPng, exportTableToPdf, loadImageAsDataUrl, PdfCell } from "../../../utils/reportExport";
import useIsMobile from "../../../hooks/useIsMobile";
import { initialsOf } from "../../Tournaments/squadUtils";
import ContributionReportSheet from "./ContributionReportSheet";
import clubLogo from "../../../assets/logo.png";
import "../../../theme/clubTable.css";
import "./MonthlyReports.css";

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;

const CLUB_NAME = "BJIT Royal Football Club";

type PaymentStatus = "paid" | "partial" | "unpaid" | "onHold";
type StatusFilter = "all" | PaymentStatus;

const STATUS_LABEL: Record<PaymentStatus, string> = {
    paid: "Fully paid",
    partial: "Partial",
    unpaid: "Unpaid",
    onHold: "On hold",
};

/**
 * What each status means on screen. One month has no "partial", and a player with nothing for it
 * is simply due; across a range the same states read as how much of it they paid.
 */
const SCREEN_LABEL: Record<"single" | "range", Record<PaymentStatus, string>> = {
    single: { paid: "Paid", partial: "Partial", unpaid: "Due", onHold: "On hold" },
    range: { paid: "Fully paid", partial: "Partial", unpaid: "Never paid", onHold: "On hold" },
};

const STATUS_TONE: Record<PaymentStatus, string> = {
    paid: "active",
    partial: "gold",
    unpaid: "inactive",
    onHold: "neutral",
};

/** The order statuses are listed in: the ones to chase first. */
const STATUS_ORDER: PaymentStatus[] = ["unpaid", "partial", "paid", "onHold"];

type SortKey = "name" | "due" | "paid";

const SORT_LABEL: Record<SortKey, string> = {
    name: "Name",
    due: "Most due",
    paid: "Top paid",
};

/** A figure for a grid cell: no currency sign and no ".00", which a column of dues does not need. */
const compact = (value: number): string => value.toLocaleString("en-US", { maximumFractionDigits: 2 });

/** Taka sign in front of a figure, a step quieter than the figure itself. */
const Money = ({ value }: { value: number }) => (
    <>
        <span className="mr-cur">৳</span>
        {fmtMoney(value)}
    </>
);

const PersonAvatar = ({ name, photo, size }: { name: string; photo?: string; size: number }) => (
    <Avatar className="mr-avatar" size={size} src={photo} alt="" aria-hidden>
        {initialsOf(name)}
    </Avatar>
);

/**
 * Months that have not happened yet cannot be paid for, and would report the whole club as
 * defaulters. The picker stops at the current month.
 */
const isFutureMonth = (month: Dayjs): boolean => month.isAfter(dayjs(), "month");

/**
 * A player is "unpaid" for a month when no collection covers them for it — the same rule the dues
 * reminder scheduler uses. The club records no expected per-player amount, so a part payment still
 * counts as paid.
 *
 * <p>Months a pause excused are not dues, so they never make a player look like a defaulter: a
 * player excused for the whole range is "on hold", and one who paid every month they actually owed
 * is fully paid even with excused months in between.
 */
const rowStatus = (row: ContributionReportRow, monthCount: number): PaymentStatus => {
    if (monthCount > 0 && row.onHoldMonthCount === monthCount) return "onHold";
    if (row.unpaidMonthCount === 0) return "paid";
    return row.paidMonthCount === 0 ? "unpaid" : "partial";
};

interface TableRow extends ContributionReportRow {
    key: number;
    status: PaymentStatus;
}

function ContributionReport() {
    const isMobile = useIsMobile(768);

    // Default to the current month — the everyday question is "who has not paid this month?".
    // Wider views are one click away in the range picker presets.
    const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs(), dayjs()]);
    const [activeOnly, setActiveOnly] = useState(true);
    const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
    const [search, setSearch] = useState("");
    const [sortKey, setSortKey] = useState<SortKey>("name");
    const [isExporting, setIsExporting] = useState(false);
    const [generatedAt, setGeneratedAt] = useState(() => dayjs().format("D MMM YYYY, h:mm A"));

    /**
     * Stamps the sheet with the current time and forces that re-render to land before the caller
     * captures it — otherwise the PNG carries whenever the page last happened to render.
     */
    const stampGeneratedAt = (): string => {
        const now = dayjs().format("D MMM YYYY, h:mm A");
        flushSync(() => setGeneratedAt(now));
        return now;
    };

    // The off-screen print sheet that both downloads are built from.
    const sheetRef = useRef<HTMLDivElement>(null);
    const [messageApi, messageContext] = message.useMessage();

    const { data, isFetching, isError, refetch } = useGetContributionReportQuery({
        from: range[0].startOf("month").format("YYYY-MM-DD"),
        to: range[1].startOf("month").format("YYYY-MM-DD"),
        activeOnly,
    });

    const report = data?.content;
    const months = useMemo(() => report?.months ?? [], [report]);

    // Only disambiguate with the year when the range actually straddles one — "Jan" reads better
    // than "Jan '25" when every column is the same year.
    const spansYears = useMemo(
        () => new Set(months.map((month) => month.slice(0, 4))).size > 1,
        [months]
    );
    const monthLabel = useCallback(
        (month: string) => dayjs(`${month}-01`).format(spansYears ? "MMM 'YY" : "MMM"),
        [spansYears]
    );

    const isSingleMonth = months.length === 1;
    const labels = SCREEN_LABEL[isSingleMonth ? "single" : "range"];

    // One month cannot be part paid, so a "Partial" filter carried over from a range would show
    // nobody. It falls back to everyone until a range is picked again.
    const activeStatus: StatusFilter = isSingleMonth && statusFilter === "partial" ? "all" : statusFilter;

    /** Every player the report returned, before the status filter and the search. */
    const allRows: TableRow[] = useMemo(
        () =>
            (report?.rows ?? []).map((row) => ({
                ...row,
                key: row.playerId,
                status: rowStatus(row, months.length),
            })),
        [report, months]
    );

    const rows: TableRow[] = useMemo(() => {
        const term = search.trim().toLowerCase();
        return allRows
            .filter((row) => activeStatus === "all" || row.status === activeStatus)
            .filter((row) => !term || row.playerName.toLowerCase().includes(term));
    }, [allRows, activeStatus, search]);

    const monthlyTotals = useMemo(
        () => months.map((month) => rows.reduce((sum, row) => sum + (row.monthlyAmounts[month] ?? 0), 0)),
        [months, rows]
    );
    const grandTotal = useMemo(() => rows.reduce((sum, row) => sum + row.totalPaid, 0), [rows]);
    const paidMonthTotal = useMemo(() => rows.reduce((sum, row) => sum + row.paidMonthCount, 0), [rows]);

    // "September 2026" for one month, "Jan 2026 — Sep 2026" across a range.
    const period = useMemo(() => {
        if (!months.length) return "";
        const first = dayjs(`${months[0]}-01`);
        if (isSingleMonth) return first.format("MMMM YYYY");
        return `${first.format("MMM YYYY")} — ${dayjs(`${months[months.length - 1]}-01`).format("MMM YYYY")}`;
    }, [months, isSingleMonth]);

    const filterLine = [
        activeOnly ? "Active players" : "All players",
        activeStatus === "all" ? null : STATUS_LABEL[activeStatus],
        search.trim() ? `Search: "${search.trim()}"` : null,
    ]
        .filter(Boolean)
        .join("  ·  ");

    const filename = isSingleMonth
        ? `contribution-report-${months[0]}`
        : `contribution-report-${range[0].format("YYYY-MM")}-to-${range[1].format("YYYY-MM")}`;

    const handleRangeChange = (value: unknown) => {
        const picked = value as [Dayjs | null, Dayjs | null] | null;
        if (picked?.[0] && picked?.[1]) {
            setRange([picked[0], picked[1]]);
        }
    };

    const paidPlayerCount = rows.filter((row) => row.paidMonthCount > 0).length;
    const fullyPaidCount = rows.filter((row) => row.status === "paid").length;
    const neverPaidCount = rows.filter((row) => row.status === "unpaid").length;
    const onHoldPlayerCount = rows.filter((row) => row.status === "onHold").length;
    const partialCount = rows.filter((row) => row.status === "partial").length;
    // Excused players owe nothing, so they belong in neither the paid nor the due column.
    const duePlayerCount = rows.length - paidPlayerCount - onHoldPlayerCount;

    const singleMonthTally = onHoldPlayerCount
        ? `${paidPlayerCount} paid / ${duePlayerCount} due / ${onHoldPlayerCount} on hold`
        : `${paidPlayerCount} paid / ${duePlayerCount} due`;

    /** The stat strip, worded for the layout in play — the PDF and the sheet must agree. */
    const summaryLine = isSingleMonth
        ? [
              `${rows.length} players`,
              `${paidPlayerCount} paid`,
              `${duePlayerCount} due`,
              onHoldPlayerCount ? `${onHoldPlayerCount} on hold` : null,
              `${fmtMoney(grandTotal)} collected`,
          ]
              .filter(Boolean)
              .join("  ·  ")
        : [
              `${rows.length} players`,
              `${fullyPaidCount} fully paid`,
              `${partialCount} partial`,
              `${neverPaidCount} never paid`,
              onHoldPlayerCount ? `${onHoldPlayerCount} on hold` : null,
              `${fmtMoney(grandTotal)} collected`,
          ]
              .filter(Boolean)
              .join("  ·  ");

    const handlePdf = async () => {
        setIsExporting(true);
        try {
            const stamped = stampGeneratedAt();
            const DUE_RED = [176, 43, 43];
            const DUE_BG = [253, 231, 231];
            const PAID_GREEN = [22, 101, 52];
            const PAID_BG = [220, 252, 231];
            const HOLD_GREY = [110, 116, 128];
            const HOLD_BG = [240, 241, 244];
            const right = { halign: "right" };
            const centre = { halign: "center" };

            // One month reads as a roster (name, amount, paid or due); a range reads as a grid.
            // Same split as the sheet, so the PDF and the PNG are the same document.
            const head = isSingleMonth
                ? ["#", "Player", "Amount", "Status"]
                : ["#", "Player", ...months.map(monthLabel), "Paid", "Total"];

            const body: PdfCell[][] = rows.map((row, index) => {
                const serial = { content: index + 1, styles: { ...centre, textColor: [122, 128, 140] } };
                const name = {
                    content: row.active ? row.playerName : `${row.playerName} (inactive)`,
                    styles: { fontStyle: "bold" },
                };

                if (isSingleMonth) {
                    const amount = row.monthlyAmounts[months[0]];
                    const hasPaid = amount !== undefined;
                    const onHold = row.onHoldMonthCount > 0;
                    return [
                        serial,
                        name,
                        { content: hasPaid ? fmtMoney(amount) : "—", styles: right },
                        {
                            content: hasPaid ? "PAID" : onHold ? "ON HOLD" : "DUE",
                            styles: {
                                ...centre,
                                fontStyle: "bold",
                                textColor: hasPaid ? PAID_GREEN : onHold ? HOLD_GREY : DUE_RED,
                                fillColor: hasPaid ? PAID_BG : onHold ? HOLD_BG : DUE_BG,
                            },
                        },
                    ];
                }

                const onHoldMonths = new Set(row.onHoldMonths);
                return [
                    serial,
                    name,
                    ...months.map((month) => {
                        const amount = row.monthlyAmounts[month];
                        if (amount !== undefined) {
                            return { content: fmtMoney(amount), styles: right };
                        }
                        return onHoldMonths.has(month)
                            ? {
                                  content: "On hold",
                                  styles: { ...centre, textColor: HOLD_GREY, fillColor: HOLD_BG },
                              }
                            : {
                                  content: "Due",
                                  styles: { ...centre, fontStyle: "bold", textColor: DUE_RED, fillColor: DUE_BG },
                              };
                    }),
                    {
                        // Out of the months they actually owed, not the whole range.
                        content: `${row.paidMonthCount}/${months.length - row.onHoldMonthCount}`,
                        styles: { ...centre, fontStyle: "bold" },
                    },
                    { content: fmtMoney(row.totalPaid), styles: { ...right, fontStyle: "bold" } },
                ];
            });

            const foot: PdfCell[][] = isSingleMonth
                ? [
                      [
                          { content: `Total (${rows.length} players)`, colSpan: 2 },
                          { content: fmtMoney(grandTotal), styles: right },
                          { content: singleMonthTally, styles: centre },
                      ],
                  ]
                : [
                      [
                          { content: `Total (${rows.length} players)`, colSpan: 2 },
                          ...monthlyTotals.map((total) => ({
                              content: total > 0 ? fmtMoney(total) : "—",
                              styles: right,
                          })),
                          { content: paidMonthTotal, styles: centre },
                          { content: fmtMoney(grandTotal), styles: right },
                      ],
                  ];

            await exportTableToPdf({
                brandName: CLUB_NAME,
                brandLogo: await loadImageAsDataUrl(clubLogo),
                title: "Monthly Contribution Report",
                meta: [
                    { label: "Period", value: period },
                    { label: "Generated", value: stamped },
                ],
                summaryLine,
                head,
                body,
                foot: rows.length ? foot : undefined,
                filename,
                // A roster fits portrait; a month-per-column grid needs the width.
                orientation: isSingleMonth ? "portrait" : "landscape",
                columnStyles: {
                    0: { cellWidth: 28, halign: "center" },
                    1: { cellWidth: isSingleMonth ? 220 : 130, halign: "left" },
                },
                note: rows.some((row) => row.onHoldMonthCount > 0)
                    ? '"Due" means no contribution was recorded for that month. "On hold" means the player was excused and owes nothing for it.'
                    : '"Due" means no contribution was recorded against that player for that month.',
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
            // The off-screen sheet is a white document, so the capture background is white too.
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

    // Players' photos, for the faces in the roster and the grid.
    const { data: playersData } = useGetPlayersQuery();
    const photoById = useMemo(() => {
        const map: Record<number, string> = {};
        playersData?.content?.forEach((player) => {
            const src = toAbsolutePlayerPhotoUrl(player.photoUrl);
            if (src) map[player.id] = src;
        });
        return map;
    }, [playersData]);

    // The summary and the chip counts describe everyone the report covers. The status chips and the
    // search only narrow the list below, so looking someone up never changes the club's figures.
    const counts = useMemo(() => {
        const tally: Record<PaymentStatus, number> = { paid: 0, partial: 0, unpaid: 0, onHold: 0 };
        allRows.forEach((row) => {
            tally[row.status] += 1;
        });
        return tally;
    }, [allRows]);

    const overall = useMemo(() => {
        const collected = allRows.reduce((sum, row) => sum + row.totalPaid, 0);
        const paidMonths = allRows.reduce((sum, row) => sum + row.paidMonthCount, 0);
        const unpaidMonths = allRows.reduce((sum, row) => sum + row.unpaidMonthCount, 0);
        const owedMonths = paidMonths + unpaidMonths;
        return {
            collected,
            paidMonths,
            unpaidMonths,
            owedMonths,
            rate: owedMonths ? Math.round((paidMonths / owedMonths) * 100) : null,
            // Excused players owe nothing, so they are left out of "of how many".
            owingPlayers: allRows.length - counts.onHold,
            chasePlayers: counts.unpaid + counts.partial,
        };
    }, [allRows, counts]);

    const sortedRows = useMemo(() => {
        const list = [...rows];
        if (sortKey === "due") {
            list.sort((a, b) => b.unpaidMonthCount - a.unpaidMonthCount || a.playerName.localeCompare(b.playerName));
        } else if (sortKey === "paid") {
            list.sort((a, b) => b.totalPaid - a.totalPaid || a.playerName.localeCompare(b.playerName));
        } else {
            list.sort((a, b) => a.playerName.localeCompare(b.playerName));
        }
        return list;
    }, [rows, sortKey]);

    // The month grid opens on the latest months, which are the ones still being collected. The
    // older ones are a swipe to the left.
    const matrixRef = useRef<HTMLDivElement>(null);
    const hasGrid = !isSingleMonth && rows.length > 0;
    useEffect(() => {
        const matrix = matrixRef.current;
        if (hasGrid && matrix) matrix.scrollLeft = matrix.scrollWidth;
    }, [hasGrid, months]);

    const statusOptions = STATUS_ORDER.filter((status) => !(isSingleMonth && status === "partial"));
    const owedOf = (row: TableRow) => months.length - row.onHoldMonthCount;
    const longMonth = (month: string) => dayjs(`${month}-01`).format("MMMM YYYY");

    const stats = isSingleMonth
        ? [
              { label: "Collected", value: <Money value={overall.collected} />, tone: "mr-gold", hint: period },
              {
                  label: "Paid",
                  value: counts.paid,
                  tone: "mr-pos",
                  hint: `of ${overall.owingPlayers} ${overall.owingPlayers === 1 ? "player" : "players"}`,
              },
              {
                  label: "Still due",
                  value: counts.unpaid,
                  tone: counts.unpaid ? "mr-neg" : "mr-pos",
                  hint: counts.unpaid === 1 ? "player" : "players",
              },
              {
                  label: "Collection rate",
                  value: overall.rate === null ? "—" : `${overall.rate}%`,
                  tone: "",
                  hint: counts.onHold ? `${counts.onHold} on hold, not counted` : "of players who owe",
              },
          ]
        : [
              {
                  label: "Collected",
                  value: <Money value={overall.collected} />,
                  tone: "mr-gold",
                  hint: `over ${months.length} months`,
              },
              {
                  label: "Paid every month",
                  value: counts.paid,
                  tone: "mr-pos",
                  hint: `of ${overall.owingPlayers} ${overall.owingPlayers === 1 ? "player" : "players"}`,
              },
              {
                  label: "Unpaid months",
                  value: overall.unpaidMonths,
                  tone: overall.unpaidMonths ? "mr-neg" : "mr-pos",
                  hint: `across ${overall.chasePlayers} ${overall.chasePlayers === 1 ? "player" : "players"}`,
              },
              {
                  label: "Collection rate",
                  value: overall.rate === null ? "—" : `${overall.rate}%`,
                  tone: "",
                  hint: `${overall.paidMonths} of ${overall.owedMonths} months paid`,
              },
          ];

    const isFiltered = activeStatus !== "all" || Boolean(search.trim());
    const shownLine = isFiltered
        ? `${rows.length} of ${allRows.length} players`
        : `${allRows.length} ${allRows.length === 1 ? "player" : "players"}`;

    const header = (
        <>
            <div className="brfc-page-header mr-header">
                <div>
                    <Title level={2} style={{ margin: 0, lineHeight: 1.1, fontSize: isMobile ? 22 : undefined }}>
                        Monthly Contribution Report
                    </Title>
                    <Text type="secondary">Who has paid their monthly contribution, month by month.</Text>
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
                        Failed to load the contribution report.
                        <Button onClick={() => refetch()}>Retry</Button>
                    </div>
                </section>
            </div>
        );
    }

    const emptyState = (
        <div className="mr-empty">
            <span className="mr-empty__icon">
                <InboxOutlined />
            </span>
            {isFetching ? "Loading the report…" : "No players match these filters"}
        </div>
    );

    /** One month: everyone as a card, grouped by where they stand, the ones to chase first. */
    const renderRoster = () => {
        const groups = STATUS_ORDER.map((status) => ({
            status,
            people: [...rows]
                .filter((row) => row.status === status)
                .sort((a, b) => a.playerName.localeCompare(b.playerName)),
        })).filter((group) => group.people.length);

        const groupTitle: Record<PaymentStatus, string> = {
            unpaid: "Still due",
            partial: "Partial",
            paid: "Paid",
            onHold: "On hold",
        };

        return groups.map(({ status, people }) => {
            const amount = people.reduce((sum, row) => sum + row.totalPaid, 0);
            return (
                <div key={status} className={`mr-group mr-group--${status}`}>
                    <div className="mr-group__head">
                        <span className="mr-group__title">
                            <i className={`mr-dot mr-dot--${status}`} />
                            {groupTitle[status]}
                        </span>
                        <span className="mr-group__meta">
                            {people.length} {people.length === 1 ? "player" : "players"}
                            {amount > 0 && (
                                <>
                                    {" · "}
                                    <Money value={amount} />
                                </>
                            )}
                        </span>
                    </div>
                    <ul className="mr-roster">
                        {people.map((row) => {
                            const paid = row.monthlyAmounts[months[0]];
                            return (
                                <li key={row.key} className={`mr-person mr-person--${row.status}`}>
                                    <PersonAvatar name={row.playerName} photo={photoById[row.playerId]} size={34} />
                                    <div className="mr-person__who">
                                        <span className="mr-person__name" title={row.playerName}>
                                            {row.playerName}
                                        </span>
                                        {!row.active && <span className="mr-tag">Inactive</span>}
                                    </div>
                                    <div className="mr-person__end">
                                        {paid !== undefined ? (
                                            <span className="mr-pos">
                                                <Money value={paid} />
                                            </span>
                                        ) : (
                                            <span className={`brfc-status brfc-status--${STATUS_TONE[row.status]}`}>
                                                <i className="brfc-status__dot" />
                                                {labels[row.status]}
                                            </span>
                                        )}
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            );
        });
    };

    /** A range: one row per player, one column per month. */
    const renderGrid = () => {
        const owedTotal = rows.reduce((sum, row) => sum + owedOf(row), 0);
        return (
            <div className="mr-matrix" ref={matrixRef}>
                <table className="mr-grid">
                    <thead>
                        <tr>
                            <th scope="col" className="mr-grid__name">
                                Player
                            </th>
                            {months.map((month) => (
                                <th key={month} scope="col">
                                    {monthLabel(month)}
                                </th>
                            ))}
                            <th scope="col" className="mr-grid__wide mr-grid__paid">
                                Paid
                            </th>
                            <th scope="col" className="mr-grid__wide mr-grid__end mr-grid__num">
                                Total
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {sortedRows.map((row) => {
                            const onHold = new Set(row.onHoldMonths);
                            const tooltip = [
                                row.unpaidMonths.length ? `Due: ${row.unpaidMonths.map(monthLabel).join(", ")}` : null,
                                row.onHoldMonths.length ? `On hold: ${row.onHoldMonths.map(monthLabel).join(", ")}` : null,
                            ].filter(Boolean);
                            return (
                                <tr key={row.key}>
                                    <th scope="row" className="mr-grid__name">
                                        <div className="mr-grid__who">
                                            <PersonAvatar name={row.playerName} photo={photoById[row.playerId]} size={26} />
                                            <div className="mr-grid__text">
                                                <span className="mr-grid__line">
                                                    <span className="mr-grid__label" title={row.playerName}>
                                                        {row.playerName}
                                                    </span>
                                                    {!row.active && <span className="mr-tag">Inactive</span>}
                                                </span>
                                                <span className="mr-grid__meta">
                                                    {owedOf(row) === 0 ? (
                                                        "On hold all period"
                                                    ) : (
                                                        <>
                                                            {row.paidMonthCount}/{owedOf(row)} paid ·{" "}
                                                            <Money value={row.totalPaid} />
                                                        </>
                                                    )}
                                                </span>
                                            </div>
                                        </div>
                                    </th>
                                    {months.map((month) => {
                                        const amount = row.monthlyAmounts[month];
                                        const state: PaymentStatus =
                                            amount !== undefined ? "paid" : onHold.has(month) ? "onHold" : "unpaid";
                                        const text =
                                            state === "paid" ? compact(amount) : state === "onHold" ? "Hold" : "Due";
                                        const spoken =
                                            state === "paid"
                                                ? `paid ৳${fmtMoney(amount)}`
                                                : state === "onHold"
                                                  ? "on hold"
                                                  : "due";
                                        return (
                                            <td key={month}>
                                                <span
                                                    className={`mr-cell mr-cell--${state}`}
                                                    title={`${row.playerName}, ${longMonth(month)}: ${spoken}`}
                                                >
                                                    {text}
                                                </span>
                                            </td>
                                        );
                                    })}
                                    <td className="mr-grid__wide mr-grid__paid">
                                        <Tooltip title={tooltip.length ? tooltip.join(" — ") : "Paid every month in range"}>
                                            <span className={`brfc-status brfc-status--${STATUS_TONE[row.status]}`}>
                                                <span className="brfc-status__dot" />
                                                {/* Out of the months they actually owed — excused months are not dues. */}
                                                {owedOf(row) === 0 ? "Hold" : `${row.paidMonthCount}/${owedOf(row)}`}
                                            </span>
                                        </Tooltip>
                                    </td>
                                    <td className="mr-grid__wide mr-grid__end mr-grid__num mr-grid__total">
                                        <Money value={row.totalPaid} />
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                    <tfoot>
                        <tr>
                            <th scope="row" className="mr-grid__name">
                                <div className="mr-grid__text">
                                    <span>Total ({rows.length})</span>
                                    <span className="mr-grid__meta">
                                        <Money value={grandTotal} />
                                    </span>
                                </div>
                            </th>
                            {monthlyTotals.map((total, index) => (
                                <td key={months[index]}>{total > 0 ? compact(total) : "—"}</td>
                            ))}
                            <td className="mr-grid__wide mr-grid__paid">
                                {paidMonthTotal}/{owedTotal}
                            </td>
                            <td className="mr-grid__wide mr-grid__end mr-grid__num">
                                <Money value={grandTotal} />
                            </td>
                        </tr>
                    </tfoot>
                </table>
            </div>
        );
    };

    return (
        <div className="brfc-page" style={{ padding: isMobile ? "12px 0" : "4px 0" }}>
            {messageContext}
            {header}

            {/* The document that gets downloaded. Rendered off-screen at a fixed width so the PNG is
                the same sheet whatever the reader's window size or theme, and never a screenshot of
                a half-scrolled table. The PDF mirrors it. */}
            <div
                ref={sheetRef}
                aria-hidden
                style={{ position: "absolute", left: -100000, top: 0, pointerEvents: "none" }}
            >
                <ContributionReportSheet
                    logo={clubLogo}
                    clubName={CLUB_NAME}
                    months={months}
                    monthLabel={monthLabel}
                    rows={rows}
                    period={period}
                    filterLine={filterLine}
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
                                { label: "Last month", value: [dayjs().subtract(1, "month"), dayjs().subtract(1, "month")] },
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
                        <span className="mr-label">Find a player</span>
                        <Input
                            allowClear
                            placeholder="Player name"
                            prefix={<SearchOutlined style={{ opacity: 0.5 }} />}
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                        />
                    </div>
                </div>
                <div className="mr-filters__row mr-filters__row--chips">
                    <div className="mr-field">
                        <span className="mr-label">Players</span>
                        <div className="mr-chips" role="group" aria-label="Players">
                            <button
                                type="button"
                                className="mr-chip"
                                aria-pressed={activeOnly}
                                onClick={() => setActiveOnly(true)}
                            >
                                Active
                            </button>
                            <button
                                type="button"
                                className="mr-chip"
                                aria-pressed={!activeOnly}
                                onClick={() => setActiveOnly(false)}
                            >
                                All players
                            </button>
                        </div>
                    </div>
                    <div className="mr-field">
                        <span className="mr-label">Status</span>
                        <div className="mr-chips" role="group" aria-label="Payment status">
                            <button
                                type="button"
                                className="mr-chip mr-chip--solid"
                                aria-pressed={activeStatus === "all"}
                                onClick={() => setStatusFilter("all")}
                            >
                                Everyone
                                <span className="mr-chip__count">{allRows.length}</span>
                            </button>
                            {statusOptions.map((status) => (
                                <button
                                    key={status}
                                    type="button"
                                    className="mr-chip"
                                    aria-pressed={activeStatus === status}
                                    onClick={() => setStatusFilter(status)}
                                >
                                    <i className={`mr-dot mr-dot--${status}`} />
                                    {labels[status]}
                                    <span className="mr-chip__count">{counts[status]}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            </section>

            {/* Where the club stands for the period */}
            <section className="mr-panel">
                <div className="mr-stats">
                    {stats.map((stat) => (
                        <div key={stat.label} className="mr-stat">
                            <div className="mr-stat__label">{stat.label}</div>
                            <div className={`mr-stat__value ${stat.tone}`}>{stat.value}</div>
                            <div className="mr-stat__hint">{stat.hint}</div>
                        </div>
                    ))}
                </div>
                {allRows.length > 0 && (
                    <div className="mr-meter">
                        <div className="mr-meter__top">
                            <span>
                                {isSingleMonth ? "This month's players" : "Players over the period"}
                            </span>
                            <span>
                                <b>{allRows.length}</b> {activeOnly ? "active" : "in all"}
                            </span>
                        </div>
                        <div className="mr-meter__bar" role="img" aria-label={statusOptions.map((status) => `${counts[status]} ${labels[status]}`).join(", ")}>
                            {statusOptions.map((status) =>
                                counts[status] ? (
                                    <span
                                        key={status}
                                        className={`mr-meter__seg mr-meter__seg--${status}`}
                                        style={{ width: `${(counts[status] / allRows.length) * 100}%` }}
                                    />
                                ) : null
                            )}
                        </div>
                        <div className="mr-meter__legend">
                            {statusOptions
                                .filter((status) => counts[status] || status === "paid" || status === "unpaid")
                                .map((status) => (
                                    <span key={status} className="mr-meter__key">
                                        <i className={`mr-dot mr-dot--${status}`} />
                                        {labels[status]} <b>{counts[status]}</b>
                                    </span>
                                ))}
                        </div>
                    </div>
                )}
            </section>

            {/* The players */}
            <section className="mr-panel">
                <header className="mr-section__head">
                    <div>
                        <div className="mr-kicker">{isSingleMonth ? period : "Month by month"}</div>
                        <div className="mr-sub">
                            {isSingleMonth ? shownLine : `${period} · ${shownLine}`}
                        </div>
                    </div>
                    {!isSingleMonth && rows.length > 1 && (
                        <div className="mr-chips" role="group" aria-label="Sort players">
                            {(Object.keys(SORT_LABEL) as SortKey[]).map((key) => (
                                <button
                                    key={key}
                                    type="button"
                                    className="mr-chip mr-chip--sm"
                                    aria-pressed={sortKey === key}
                                    onClick={() => setSortKey(key)}
                                >
                                    {SORT_LABEL[key]}
                                </button>
                            ))}
                        </div>
                    )}
                </header>

                <Spin spinning={isFetching}>
                    {!rows.length ? emptyState : isSingleMonth ? renderRoster() : renderGrid()}
                </Spin>

                {rows.length > 0 && (
                    <div className="mr-note">
                        {!isSingleMonth && (
                            <span className="mr-legend" style={{ marginBottom: 8 }}>
                                <span className="mr-legend__key">
                                    <i className="mr-legend__swatch mr-cell mr-cell--paid" /> Paid
                                </span>
                                <span className="mr-legend__key">
                                    <i className="mr-legend__swatch mr-cell mr-cell--unpaid" /> Due
                                </span>
                                <span className="mr-legend__key">
                                    <i className="mr-legend__swatch mr-cell mr-cell--onHold" /> On hold
                                </span>
                            </span>
                        )}
                        "Due" means no contribution was recorded for that month. "On hold" means the player
                        was excused and owes nothing for it.
                    </div>
                )}
            </section>
        </div>
    );
}

export default ContributionReport;
