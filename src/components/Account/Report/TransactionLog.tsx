import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { Button, DatePicker, Dropdown, Input, Pagination, Spin, Typography, message } from "antd";
import type { MenuProps } from "antd";
import {
    ArrowDownOutlined,
    ArrowUpOutlined,
    DownloadOutlined,
    EditOutlined,
    FileImageOutlined,
    FilePdfOutlined,
    FileTextOutlined,
    InboxOutlined,
    ReloadOutlined,
    SearchOutlined,
    SwapOutlined,
} from "@ant-design/icons";
import dayjs, { Dayjs } from "dayjs";
import moment from "moment";
import {
    useGetTransactionLogQuery,
    useLazyGetTransactionLogQuery,
} from "../../../state/features/account/transactionLogSlice";
import type {
    TransactionLogEntry,
    TransactionLogSource,
} from "../../../interfaces/ITransactionLog";
import { fmtMoney } from "../../../utils/acFormat";
import {
    exportNodeToPng,
    exportTableToPdf,
    loadImageAsDataUrl,
    PdfCell,
} from "../../../utils/reportExport";
import TransactionLogSheet from "./TransactionLogSheet";
import useIsMobile from "../../../hooks/useIsMobile";
import clubLogo from "../../../assets/logo.png";
import "../../../theme/clubTable.css";
import "./TransactionLog.css";

const { Title, Text } = Typography;
const { RangePicker } = DatePicker;

/** How the four sources read on screen: label, the class suffix that colours them, and an icon. */
const SOURCE_META: Record<TransactionLogSource, { label: string; tone: string; icon: ReactNode }> = {
    COLLECTION: { label: "Collection", tone: "collection", icon: <ArrowDownOutlined /> },
    BILL_PAYMENT: { label: "Bill Payment", tone: "bill", icon: <ArrowUpOutlined /> },
    VOUCHER: { label: "Voucher", tone: "voucher", icon: <FileTextOutlined /> },
    CASH_TRANSFER: { label: "Handover", tone: "handover", icon: <SwapOutlined /> },
};

const ALL_SOURCES = Object.keys(SOURCE_META) as TransactionLogSource[];

/** A figure with the taka sign a step quieter than the number. */
const Money = ({ value }: { value: number }) => (
    <>
        <span className="tx-cur">৳</span>
        {fmtMoney(value)}
    </>
);

/** An amount signed and coloured by direction. A handover is neither in nor out, so it stays plain. */
const DirectedAmount = ({ entry }: { entry: TransactionLogEntry }) => {
    const tone = entry.direction === "IN" ? "tx-in" : entry.direction === "OUT" ? "tx-out" : "tx-transfer";
    const sign = entry.direction === "IN" ? "+" : entry.direction === "OUT" ? "−" : "";
    return (
        <span className={tone}>
            {sign}
            <Money value={entry.amount} />
        </span>
    );
};

/** In less out for a set of entries; handovers move cash without changing it, so they add nothing. */
const netOf = (entries: TransactionLogEntry[]) =>
    entries.reduce(
        (sum, e) => sum + (e.direction === "IN" ? e.amount : e.direction === "OUT" ? -e.amount : 0),
        0
    );

/** Posting and handover states share one column, so they share one tone map. */
const STATUS_TONE: Record<string, string> = {
    POSTED: "active",
    ACCEPTED: "active",
    UNPOSTED: "gold",
    PENDING: "gold",
    REJECTED: "inactive",
    CANCELLED: "inactive",
};

/** The log is read by date, and no movement can be recorded in the future. */
const isFutureDay = (day: Dayjs): boolean => day.isAfter(dayjs(), "day");

/** Server-side timestamps are UTC; the reader wants their own clock. */
const localStamp = (value: string | null): string =>
    value ? moment.utc(value).local().format("YYYY-MMM-DD h:mm A") : "";

/** The same moment, short enough for a list row: the year only when it is not this one. */
const shortStamp = (value: string | null): string => {
    if (!value) return "";
    const local = moment.utc(value).local();
    return local.format(local.year() === moment().year() ? "D MMM, h:mm A" : "D MMM YYYY, h:mm A");
};

const CLUB_NAME = "BJIT Royal Football Club";

const DOWNLOAD_PAGE_SIZE = 500;

/**
 * The most rows one document carries.
 *
 * <p>Past this a PNG stops being readable and a PDF stops being a document, so a download says what
 * it left out rather than running away with the whole ledger.
 */
const DOWNLOAD_MAX_ROWS = 2000;

const statusPill = (status: string | null) => {
    if (!status) return null;
    const tone = STATUS_TONE[status] ?? "neutral";
    return (
        <span className={`brfc-status brfc-status--${tone}`}>
            <span className="brfc-status__dot" />
            {status.charAt(0) + status.slice(1).toLowerCase()}
        </span>
    );
};

function TransactionLog() {
    const isMobile = useIsMobile(768);
    const isPhone = useIsMobile(575);

    // The current month so far, matching the endpoint's own default — the month being reconciled is
    // what this screen gets opened for. Wider ranges are one click away in the presets.
    const [range, setRange] = useState<[Dayjs, Dayjs]>([dayjs().startOf("month"), dayjs()]);
    const [sources, setSources] = useState<TransactionLogSource[]>([]);
    const [searchInput, setSearchInput] = useState("");
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(0);
    const [pageSize, setPageSize] = useState(50);
    const [isExporting, setIsExporting] = useState(false);
    const [messageApi, messageContext] = message.useMessage();

    // What the downloaded document shows. The table on screen holds one server page, but a download
    // is expected to carry the whole filtered period, so it is fetched and staged here first.
    const [sheetEntries, setSheetEntries] = useState<TransactionLogEntry[]>([]);
    const [omittedCount, setOmittedCount] = useState(0);
    const [generatedAt, setGeneratedAt] = useState(() => dayjs().format("D MMM YYYY, h:mm A"));
    const sheetRef = useRef<HTMLDivElement>(null);

    // Typing shouldn't fire a request per keystroke — the server re-merges four tables each time.
    useEffect(() => {
        const timer = setTimeout(() => setSearch(searchInput.trim()), 400);
        return () => clearTimeout(timer);
    }, [searchInput]);

    // Any change to what is being asked for puts the reader back on the first page; staying on
    // page 7 of a result that now has two pages would just show them an empty table.
    useEffect(() => {
        setPage(0);
    }, [range, sources, search, pageSize]);

    const params = useMemo(
        () => ({
            from: range[0].format("YYYY-MM-DD"),
            to: range[1].format("YYYY-MM-DD"),
            ...(sources.length ? { sources } : {}),
            ...(search ? { search } : {}),
            page,
            size: pageSize,
        }),
        [range, sources, search, page, pageSize]
    );

    const { data, isFetching, isError, refetch } = useGetTransactionLogQuery(params);
    const [fetchLog] = useLazyGetTransactionLogQuery();

    const log = data?.content;
    const entries = useMemo(() => log?.entries ?? [], [log]);
    const summary = log?.summary;

    // Consecutive entries on the same day share a heading; the server sends them newest first.
    const days = useMemo(() => {
        const groups: { date: string; entries: TransactionLogEntry[] }[] = [];
        for (const entry of entries) {
            const last = groups[groups.length - 1];
            if (last && last.date === entry.date) last.entries.push(entry);
            else groups.push({ date: entry.date, entries: [entry] });
        }
        return groups;
    }, [entries]);

    /** A type chip toggles in or out of the filter; picking every type is the same as All. */
    const toggleSource = (source: TransactionLogSource) =>
        setSources((current) => {
            const next = current.includes(source)
                ? current.filter((s) => s !== source)
                : [...current, source];
            return next.length === ALL_SOURCES.length ? [] : next;
        });

    const period = `${range[0].format("D MMM YYYY")} — ${range[1].format("D MMM YYYY")}`;
    const filename = `transaction-log-${params.from}-to-${params.to}`;

    /**
     * Pulls every page the current filters match, not just the one on screen, and stages it into
     * the off-screen sheet.
     *
     * <p>Downloading the visible page would quietly hand someone a 50-row document when they asked
     * for the year, which is worse than no download at all.
     *
     * <p>The write is flushed synchronously so the PNG capture below reads the rows this call just
     * fetched rather than the previous download's.
     */
    const stageDocument = async (): Promise<TransactionLogEntry[]> => {
        const collected: TransactionLogEntry[] = [];
        let logPage = 0;
        let totalPages = 1;
        let totalEntries = 0;

        while (logPage < totalPages && collected.length < DOWNLOAD_MAX_ROWS) {
            const result = await fetchLog(
                { ...params, page: logPage, size: DOWNLOAD_PAGE_SIZE },
                true
            ).unwrap();
            collected.push(...(result.content?.entries ?? []));
            totalPages = result.content?.totalPages ?? 0;
            totalEntries = result.content?.totalEntries ?? collected.length;
            logPage += 1;
        }

        const kept = collected.slice(0, DOWNLOAD_MAX_ROWS);
        flushSync(() => {
            setSheetEntries(kept);
            setOmittedCount(Math.max(0, totalEntries - kept.length));
            setGeneratedAt(dayjs().format("D MMM YYYY, h:mm A"));
        });
        return kept;
    };

    const handlePdf = async () => {
        setIsExporting(true);
        try {
            const rows = await stageDocument();
            if (!rows.length) {
                messageApi.info("Nothing to download for these filters.");
                return;
            }

            const right = { halign: "right" };
            const centre = { halign: "center" };
            const MUTED = [122, 128, 140];

            const body: PdfCell[][] = rows.map((entry, index) => [
                { content: index + 1, styles: { ...centre, textColor: MUTED } },
                { content: entry.date, styles: centre },
                { content: SOURCE_META[entry.source]?.label ?? entry.source, styles: { fontStyle: "bold" } },
                entry.reference ?? "—",
                entry.party ?? "—",
                { content: entry.description ?? "—", styles: { textColor: MUTED } },
                {
                    // A plain hyphen, not the minus sign the screen uses: jsPDF's built-in
                    // Helvetica cannot render U+2212 and would print junk in its place.
                    content:
                        (entry.direction === "IN" ? "+" : entry.direction === "OUT" ? "-" : "") +
                        fmtMoney(entry.amount),
                    styles: { ...right, fontStyle: "bold" },
                },
                { content: entry.status ?? "—", styles: { ...centre, textColor: MUTED } },
                `${entry.enteredBy ?? "—"}\n${localStamp(entry.enteredAt)}`,
                entry.modifiedAt
                    ? `${entry.modifiedBy ?? "Unknown"}\n${localStamp(entry.modifiedAt)}`
                    : { content: "Never edited", styles: { textColor: MUTED } },
            ]);

            await exportTableToPdf({
                brandName: CLUB_NAME,
                brandLogo: await loadImageAsDataUrl(clubLogo),
                title: "Transaction Log",
                meta: [
                    { label: "Period", value: period },
                    { label: "Generated", value: dayjs().format("D MMM YYYY, h:mm A") },
                ],
                summaryLine:
                    `In ${fmtMoney(summary?.totalIn ?? 0)}  ·  Out ${fmtMoney(summary?.totalOut ?? 0)}  ·  ` +
                    `Net ${fmtMoney(summary?.net ?? 0)}  ·  ` +
                    `Handed over ${fmtMoney(summary?.totalTransferred ?? 0)}  ·  ` +
                    `${summary?.entryCount ?? rows.length} transactions`,
                head: [
                    "#",
                    "Date",
                    "Type",
                    "Reference",
                    "Party",
                    "Description",
                    "Amount",
                    "Status",
                    "Entered by",
                    "Last changed",
                ],
                body,
                filename,
                orientation: "landscape",
                columnStyles: {
                    0: { cellWidth: 24, halign: "center" },
                    1: { cellWidth: 58 },
                    2: { cellWidth: 62 },
                    3: { cellWidth: 74 },
                    6: { cellWidth: 66 },
                    7: { cellWidth: 52 },
                    8: { cellWidth: 84 },
                    9: { cellWidth: 84 },
                },
                note:
                    "A handover moves cash between custodians without changing what the club holds, so it " +
                    "is shown unsigned and left out of Net. Never edited means the row has not been " +
                    "touched since it was entered." +
                    (omittedCount > 0
                        ? ` This document covers the first ${rows.length} transactions of the period; narrow the date range to see the rest.`
                        : ""),
            });
            messageApi.success("PDF downloaded.");
        } catch {
            // The API layer already reports a failed fetch; this covers building the document.
            messageApi.error("Could not build the PDF. Please try again.");
        } finally {
            setIsExporting(false);
        }
    };

    const handlePng = async () => {
        setIsExporting(true);
        try {
            const rows = await stageDocument();
            if (!rows.length) {
                messageApi.info("Nothing to download for these filters.");
                return;
            }
            if (!sheetRef.current) return;
            await exportNodeToPng(sheetRef.current, filename, "#FFFFFF");
            messageApi.success("Image downloaded.");
        } catch {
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

    const totals = [
        { label: "Money in", icon: <ArrowDownOutlined />, value: <span className="tx-in"><Money value={summary?.totalIn ?? 0} /></span> },
        { label: "Money out", icon: <ArrowUpOutlined />, value: <span className="tx-out"><Money value={summary?.totalOut ?? 0} /></span> },
        {
            label: "Net",
            icon: null,
            value: (
                <span className={(summary?.net ?? 0) < 0 ? "tx-out" : "tx-in"}>
                    {(summary?.net ?? 0) < 0 ? "−" : ""}
                    <Money value={Math.abs(summary?.net ?? 0)} />
                </span>
            ),
        },
        {
            label: "Handed over",
            icon: <SwapOutlined />,
            value: (
                <span className="tx-total__value--gold">
                    <Money value={summary?.totalTransferred ?? 0} />
                </span>
            ),
        },
    ];

    const totalEntries = log?.totalEntries ?? 0;
    const firstShown = totalEntries ? page * pageSize + 1 : 0;
    const lastShown = Math.min(totalEntries, page * pageSize + entries.length);

    const renderEntry = (entry: TransactionLogEntry) => {
        const meta = SOURCE_META[entry.source] ?? { label: entry.source, tone: "voucher", icon: <FileTextOutlined /> };
        const edited = Boolean(entry.modifiedBy || entry.modifiedAt);
        return (
            <li key={`${entry.source}-${entry.sourceId}`} className={`tx-row tx-row--${meta.tone}`}>
                <span className="tx-row__icon" aria-hidden>
                    {meta.icon}
                </span>
                <div className="tx-row__main">
                    <div className="tx-row__party" title={entry.party ?? undefined}>
                        {entry.party ?? meta.label}
                    </div>
                    <div className="tx-row__meta">
                        <span className="tx-row__type">{meta.label}</span>
                        {entry.reference && <span className="tx-code">{entry.reference}</span>}
                        {entry.description && (
                            <span className="tx-row__desc" title={entry.description}>
                                {entry.description}
                            </span>
                        )}
                    </div>
                </div>
                {/* Who recorded it, and whether anyone changed it afterwards: the reason this
                    screen exists. */}
                <div className="tx-row__audit">
                    <span>
                        Entered by <b>{entry.enteredBy ?? "unknown"}</b>
                        {entry.enteredAt && (
                            <span className="tx-row__when" title={localStamp(entry.enteredAt)}>
                                {" · "}
                                {shortStamp(entry.enteredAt)}
                            </span>
                        )}
                    </span>
                    {edited ? (
                        <span className="tx-row__edited">
                            <EditOutlined /> Edited by <b>{entry.modifiedBy ?? "unknown"}</b>
                            {entry.modifiedAt && (
                                <span className="tx-row__when" title={localStamp(entry.modifiedAt)}>
                                    {" · "}
                                    {shortStamp(entry.modifiedAt)}
                                </span>
                            )}
                        </span>
                    ) : (
                        <span className="tx-row__never">Never edited</span>
                    )}
                </div>
                <div className="tx-row__status">{statusPill(entry.status)}</div>
                <div className="tx-row__amount">
                    <DirectedAmount entry={entry} />
                </div>
            </li>
        );
    };

    const header = (
        <>
            <div className="brfc-page-header tx-header">
                <div>
                    <Title level={2} style={{ margin: 0, lineHeight: 1.1, fontSize: isMobile ? 22 : undefined }}>
                        Transaction Log
                    </Title>
                    <Text type="secondary">
                        Every collection, bill payment, voucher and cash handover — with who recorded it.
                    </Text>
                </div>
                <div className="tx-actions">
                    <Button icon={<ReloadOutlined />} onClick={() => refetch()} loading={isFetching}>
                        Refresh
                    </Button>
                    <Dropdown menu={downloadMenu} disabled={isFetching || !entries.length}>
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
                <section className="tx-panel">
                    <div className="tx-empty">
                        <span className="tx-empty__icon">
                            <InboxOutlined />
                        </span>
                        Failed to load the transaction log.
                        <Button onClick={() => refetch()}>Retry</Button>
                    </div>
                </section>
            </div>
        );
    }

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
                <TransactionLogSheet
                    logo={clubLogo}
                    clubName={CLUB_NAME}
                    entries={sheetEntries}
                    summary={summary}
                    sourceLabel={(entry) => SOURCE_META[entry.source]?.label ?? entry.source}
                    stamp={localStamp}
                    period={period}
                    generatedAt={generatedAt}
                    omittedCount={omittedCount}
                />
            </div>

            {/* Filters */}
            <section className="tx-panel tx-filters">
                <div className="tx-filters__row">
                    <div className="tx-field">
                        <span className="tx-label">Date range</span>
                        <RangePicker
                            value={range}
                            onChange={(picked) => {
                                const value = picked as [Dayjs | null, Dayjs | null] | null;
                                if (value?.[0] && value?.[1]) {
                                    setRange([value[0], value[1]]);
                                }
                            }}
                            disabledDate={isFutureDay}
                            allowClear={false}
                            inputReadOnly={isMobile}
                            classNames={{ popup: { root: "brfc-range-popup" } }}
                            presets={[
                                { label: "This month", value: [dayjs().startOf("month"), dayjs()] },
                                { label: "Last 3 months", value: [dayjs().subtract(3, "month"), dayjs()] },
                                { label: "This year", value: [dayjs().startOf("year"), dayjs()] },
                                { label: "Last 12 months", value: [dayjs().subtract(12, "month"), dayjs()] },
                            ]}
                        />
                    </div>
                    <div className="tx-field">
                        <span className="tx-label">Search</span>
                        <Input
                            allowClear
                            placeholder="Reference, player, cost type or who entered it"
                            prefix={<SearchOutlined style={{ opacity: 0.5 }} />}
                            value={searchInput}
                            onChange={(event) => setSearchInput(event.target.value)}
                        />
                    </div>
                </div>
                <div className="tx-field">
                    <span className="tx-label">Type</span>
                    <div className="tx-chips" role="group" aria-label="Transaction type">
                        <button
                            type="button"
                            className="tx-chip tx-chip--all"
                            aria-pressed={sources.length === 0}
                            onClick={() => setSources([])}
                        >
                            All types
                        </button>
                        {ALL_SOURCES.map((source) => (
                            <button
                                key={source}
                                type="button"
                                className="tx-chip"
                                aria-pressed={sources.includes(source)}
                                onClick={() => toggleSource(source)}
                            >
                                <i className={`tx-dot tx-dot--${SOURCE_META[source].tone}`} />
                                {SOURCE_META[source].label}
                            </button>
                        ))}
                    </div>
                </div>
            </section>

            {/* Totals across everything the filters match, not just the page on screen */}
            <section className="tx-panel tx-totals">
                <div className="tx-totals__grid">
                    {totals.map((total) => (
                        <div key={total.label} className="tx-total">
                            <div className="tx-total__label">
                                {total.icon}
                                {total.label}
                            </div>
                            <div className="tx-total__value">{total.value}</div>
                        </div>
                    ))}
                </div>
                <div className="tx-note">
                    A handover moves cash between holders without changing what the club has, so it is left
                    out of Net.
                </div>
            </section>

            {/* The entries */}
            <section className="tx-panel tx-list">
                <header className="tx-list__head">
                    <div>
                        <div className="tx-kicker">Transactions</div>
                        <div className="tx-sub">
                            {period} · {summary?.entryCount ?? totalEntries}{" "}
                            {(summary?.entryCount ?? totalEntries) === 1 ? "entry" : "entries"}
                        </div>
                    </div>
                </header>

                <Spin spinning={isFetching}>
                    {entries.length ? (
                        <>
                            <div className="tx-cols" aria-hidden>
                                <span className="tx-cols__main">Transaction</span>
                                <span className="tx-cols__audit">Recorded</span>
                                <span className="tx-cols__status">Status</span>
                                <span className="tx-cols__amount">Amount</span>
                            </div>
                            {days.map((day) => (
                                <div key={day.date} className="tx-day">
                                    <div className="tx-day__head">
                                        <span>{dayjs(day.date).format("ddd, DD MMM YYYY")}</span>
                                        <span className="tx-day__meta">
                                            {day.entries.length} {day.entries.length === 1 ? "entry" : "entries"}
                                            {day.entries.length > 1 && netOf(day.entries) !== 0 && (
                                                <span className={netOf(day.entries) < 0 ? "tx-out" : "tx-in"}>
                                                    {netOf(day.entries) < 0 ? "−" : "+"}
                                                    <Money value={Math.abs(netOf(day.entries))} />
                                                </span>
                                            )}
                                        </span>
                                    </div>
                                    <ul className="tx-day__list">{day.entries.map(renderEntry)}</ul>
                                </div>
                            ))}
                        </>
                    ) : (
                        <div className="tx-empty">
                            <span className="tx-empty__icon">
                                <InboxOutlined />
                            </span>
                            {isFetching ? "Loading transactions…" : "No transactions match these filters"}
                        </div>
                    )}
                </Spin>

                {totalEntries > 0 && (
                    <footer className="tx-list__foot">
                        {/* The range, not just the count: on a paged log "where am I" is the question
                            a bare total leaves unanswered. */}
                        <span>
                            Showing {firstShown}–{lastShown} of {totalEntries}
                        </span>
                        {/* The server pages this, so the control is told where it is rather than
                            working it out from entries that only ever hold one page. */}
                        <Pagination
                            current={page + 1}
                            pageSize={pageSize}
                            total={totalEntries}
                            simple={isPhone}
                            showSizeChanger={!isPhone}
                            pageSizeOptions={["25", "50", "100", "200"]}
                            hideOnSinglePage={false}
                            onChange={(nextPage, nextSize) => {
                                setPage(nextPage - 1);
                                setPageSize(nextSize);
                            }}
                        />
                    </footer>
                )}
            </section>
        </div>
    );
}

export default TransactionLog;
