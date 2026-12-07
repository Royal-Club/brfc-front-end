import { ReactNode, useMemo, useState } from "react";
import { Tooltip } from "antd";
import { CloseOutlined, CreditCardOutlined, EditOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { useSelector } from "react-redux";
import IAcBillPayment from "../../../interfaces/IAcBillPayment";
import { selectLoginInfo } from "../../../state/slices/loginInfoSlice";
import { useGetAcBillPaymentsQuery } from "../../../state/features/account/accountSlice";
import { useGetMyCashInHandQuery } from "../../../state/features/account/myCashInHandSlice";
import { isAdmin } from "../../../utils/roleUtils";
import {
    AcHead,
    ChipOption,
    CustodianButton,
    EmptyState,
    ErrorState,
    FilterChips,
    Money,
    SearchBox,
    SkeletonRows,
    YearStepper,
    matchesQuery,
} from "../AcKit";
import MonthTiles, { MonthTotal, MonthUnit } from "../MonthTiles";
import BillPaymentFormModal from "./BillPaymentFormModal";
import { costTypeLabel } from "./costTypeLabel";

const BILLS_UNIT: MonthUnit = { one: "bill", many: "bills", short: "bills", joiner: "on" };

/** The "every type" chip. Cost type ids are positive, so this never clashes with one. */
const ALL = "all";

interface MonthGroup {
    key: string;
    label: string;
    rows: IAcBillPayment[];
    total: number;
}

/** "৳96k" on a chip, where the whole figure would make the row of chips wrap. */
const fmtShort = (value: number) =>
    value >= 1000 ? `৳${(value / 1000).toFixed(value >= 100000 ? 0 : 1).replace(/\.0$/, "")}k` : `৳${Math.round(value)}`;

/**
 * Club spending: what each month cost, what it went on, and the payments themselves grouped by
 * the month they were paid in.
 */
function AcBillPayment() {
    const loginInfo = useSelector(selectLoginInfo);
    const canManage = isAdmin(loginInfo.roles ?? []);

    const { data, isLoading, isError, refetch } = useGetAcBillPaymentsQuery();
    // Admins only: the endpoint is closed to players, and only an admin could act on the answer.
    const { data: cashData } = useGetMyCashInHandQuery(undefined, { skip: !canManage });
    const cash = cashData?.content;

    // Fixed for the visit, so the figures don't shift under a page left open past midnight.
    const [now] = useState(() => dayjs());
    const [year, setYear] = useState<number | null>(null);
    const [month, setMonth] = useState<number | null>(null);
    const [type, setType] = useState<string>(ALL);
    const [search, setSearch] = useState("");
    const [modalOpen, setModalOpen] = useState(false);
    /** The payment being corrected, or null when the modal records a new one. */
    const [editing, setEditing] = useState<IAcBillPayment | null>(null);

    // Newest first, as the server sends them.
    const payments = useMemo(() => data?.content ?? [], [data]);

    const years = useMemo(() => {
        const found = payments.map(p => dayjs(p.paymentDate).year());
        return { min: Math.min(now.year(), ...found), max: Math.max(now.year(), ...found) };
    }, [payments, now]);
    // This year until another is picked, unless this year has nothing and an earlier one does.
    const defaultYear = useMemo(() => {
        const withData = new Set(payments.map(p => dayjs(p.paymentDate).year()));
        if (withData.size === 0 || withData.has(now.year())) return now.year();
        return Math.max(...Array.from(withData));
    }, [payments, now]);
    const shownYear = year ?? defaultYear;

    // Header figures, always about now rather than the year being browsed.
    const header = useMemo(() => {
        let monthTotal = 0;
        let yearTotal = 0;
        const byType = new Map<string, number>();
        for (const p of payments) {
            const paid = dayjs(p.paymentDate);
            if (paid.year() !== now.year()) continue;
            yearTotal += Number(p.amount);
            if (paid.month() === now.month()) monthTotal += Number(p.amount);
            const name = p.costType?.name ?? "";
            byType.set(name, (byType.get(name) ?? 0) + Number(p.amount));
        }
        const top = Array.from(byType.entries()).sort((a, b) => b[1] - a[1])[0];
        return { monthTotal, yearTotal, top };
    }, [payments, now]);

    const inYear = useMemo(() => payments.filter(p => dayjs(p.paymentDate).year() === shownYear), [payments, shownYear]);

    // What the year (or the month picked) went on, biggest first; each is a filter chip.
    const typeChips = useMemo<ChipOption<string>[]>(() => {
        const totals = new Map<string, { label: string; total: number }>();
        let all = 0;
        for (const p of inYear) {
            if (month !== null && dayjs(p.paymentDate).month() !== month) continue;
            const key = String(p.costType?.id ?? 0);
            const entry = totals.get(key) ?? { label: costTypeLabel(p.costType?.name ?? ""), total: 0 };
            entry.total += Number(p.amount);
            totals.set(key, entry);
            all += Number(p.amount);
        }
        if (type !== ALL && !totals.has(type)) {
            const picked = payments.find(p => String(p.costType?.id) === type);
            totals.set(type, { label: costTypeLabel(picked?.costType?.name ?? ""), total: 0 });
        }
        return [
            { key: ALL, label: "All", count: fmtShort(all) },
            ...Array.from(totals.entries())
                .sort((a, b) => b[1].total - a[1].total)
                .map(([key, entry]) => ({ key, label: entry.label, count: fmtShort(entry.total) })),
        ];
    }, [inYear, month, type, payments]);

    const ofType = useMemo(
        () => (type === ALL ? inYear : inYear.filter(p => String(p.costType?.id) === type)),
        [inYear, type]
    );

    const monthTotals = useMemo<MonthTotal[]>(() => {
        const totals = Array.from({ length: 12 }, () => ({ total: 0, count: 0 }));
        for (const p of ofType) {
            const slot = totals[dayjs(p.paymentDate).month()];
            slot.total += Number(p.amount);
            slot.count += 1;
        }
        return totals;
    }, [ofType]);

    const shown = useMemo(
        () =>
            ofType.filter(
                p =>
                    (month === null || dayjs(p.paymentDate).month() === month) &&
                    matchesQuery(
                        search,
                        p.code,
                        p.voucherCode,
                        p.description,
                        p.costType?.name,
                        costTypeLabel(p.costType?.name ?? ""),
                        p.costType?.chartName,
                        p.amount
                    )
            ),
        [ofType, month, search]
    );

    // Latest month first; inside a month, the latest paid first.
    const groups = useMemo<MonthGroup[]>(() => {
        const byMonth = new Map<string, IAcBillPayment[]>();
        for (const p of shown) {
            const key = dayjs(p.paymentDate).format("YYYY-MM");
            byMonth.set(key, [...(byMonth.get(key) ?? []), p]);
        }
        return Array.from(byMonth.entries())
            .sort(([a], [b]) => b.localeCompare(a))
            .map(([key, rows]) => ({
                key,
                label: dayjs(`${key}-01`).format("MMMM YYYY"),
                rows: [...rows].sort((a, b) => dayjs(b.paymentDate).diff(dayjs(a.paymentDate)) || b.id - a.id),
                total: rows.reduce((sum, r) => sum + Number(r.amount), 0),
            }));
    }, [shown]);

    const shownTotal = groups.reduce((sum, g) => sum + g.total, 0);
    const filtered = month !== null || type !== ALL || search.trim() !== "";
    const typeName = type === ALL ? null : typeChips.find(chip => chip.key === type)?.label ?? null;
    const scopeName = month === null ? String(shownYear) : dayjs().year(shownYear).month(month).format("MMMM YYYY");

    const pickYear = (next: number) => {
        setYear(next);
        setMonth(null);
    };

    const clearFilters = () => {
        setMonth(null);
        setType(ALL);
        setSearch("");
    };

    const openCreate = () => {
        setEditing(null);
        setModalOpen(true);
    };

    const openEdit = (payment: IAcBillPayment) => {
        setEditing(payment);
        setModalOpen(true);
    };

    const closeModal = () => {
        setModalOpen(false);
        setEditing(null);
    };

    /*
     * The same three layouts as the collections list (see acPages.css): one line per payment on a
     * wide panel in ledger order (date, references, what and why, amount), stacked cells on a
     * medium one, and what plus amount on a phone.
     */
    const row = (p: IAcBillPayment) => {
        const paid = dayjs(p.paymentDate);
        const typeLabel = costTypeLabel(p.costType?.name ?? "");
        return (
            <li key={p.id} className="acp-tr acp-tr--hover acl-row">
                <span className="acl-date acl-c-date" title={`Paid ${paid.format("dddd, D MMMM YYYY")}`}>
                    <b>{paid.format("DD")}</b> {paid.format("MMM")}
                    <span className="acl-date__yr"> {paid.format("YYYY")}</span>
                </span>
                <span className="acp-code acl-w" title="Bill ID">
                    {p.code}
                </span>
                <span className="acl-voucher acl-w" title="Payment voucher">
                    {p.voucherCode ?? "—"}
                </span>
                <span className="acp-stack abp-what">
                    <span className="abp-what__line">
                        <span
                            className="abp-type"
                            title={p.costType?.chartName ? `${typeLabel}: posts to ${p.costType.chartName}` : typeLabel}
                        >
                            <span className="abp-type__dot" />
                            {typeLabel}
                        </span>
                        {p.costType && !p.costType.active && <span className="acp-tag acp-tag--off">Retired</span>}
                    </span>
                    {p.description && (
                        <span className="acp-desc acl-m" title={p.description}>
                            {p.description}
                        </span>
                    )}
                    <span className="acl-mini">
                        {paid.format("DD MMM")} · <span className="acp-code">{p.code}</span>
                    </span>
                </span>
                <span className="acl-note acl-w" title={p.description || undefined}>
                    {p.description || <span className="acl-none">—</span>}
                </span>
                <span className="acp-stack acl-amt">
                    <Money value={Number(p.amount)} className="acl-amt__total" />
                </span>
                <span className="acp-stack acl-ref acl-m">
                    <span className="acp-code" title="Bill ID">
                        {p.code}
                    </span>
                    <span className="acl-voucher" title="Payment voucher">
                        {p.voucherCode ?? "No voucher"}
                    </span>
                </span>
                {canManage && (
                    <span className="acp-actions">
                        <Tooltip title="Edit bill payment">
                            <button
                                type="button"
                                className="acp-icon-btn"
                                aria-label={`Edit bill ${p.code}`}
                                onClick={() => openEdit(p)}
                            >
                                <EditOutlined />
                            </button>
                        </Tooltip>
                    </span>
                )}
            </li>
        );
    };

    let body: ReactNode;
    if (isLoading) {
        body = <SkeletonRows rows={7} />;
    } else if (isError) {
        body = <ErrorState what="bill payments" onRetry={refetch} />;
    } else if (payments.length === 0) {
        body = (
            <EmptyState
                action={
                    canManage && cash?.custodian ? (
                        <button type="button" className="acp-btn" onClick={openCreate}>
                            Record the first bill payment
                        </button>
                    ) : undefined
                }
            >
                No bill payments recorded yet.
            </EmptyState>
        );
    } else {
        body = (
            <>
                <MonthTiles
                    title={typeName ? `${typeName} by month` : "Spent by month"}
                    year={shownYear}
                    months={monthTotals}
                    unit={BILLS_UNIT}
                    selected={month}
                    onSelect={setMonth}
                />
                {groups.length === 0 ? (
                    <EmptyState
                        action={
                            filtered ? (
                                <button type="button" className="acp-btn" onClick={clearFilters}>
                                    Show all of {shownYear}
                                </button>
                            ) : undefined
                        }
                    >
                        {search.trim()
                            ? `No bill payments in ${scopeName} match "${search.trim()}".`
                            : `Nothing paid${typeName ? ` for ${typeName.toLowerCase()}` : ""} in ${scopeName}.`}
                    </EmptyState>
                ) : (
                    <ul className={`acl-list acl-list--bills${canManage ? " acl-list--edit" : ""}`}>
                        <li className="acp-tr acp-thead acl-row" aria-hidden>
                            <span className="acl-c-date">Paid on</span>
                            <span className="acl-w">Bill ID</span>
                            <span className="acl-w">Voucher</span>
                            <span>For</span>
                            <span className="acl-w">Comment</span>
                            <span className="acp-r">Amount</span>
                            <span className="acl-ref acl-m">Reference</span>
                            {canManage && <span />}
                        </li>
                        {groups.map(group => (
                            <li key={group.key} className="acl-group">
                                <div className="acp-tr acp-group acl-row">
                                    <span className="acp-group__name acl-lead">
                                        <span className="acp-panel__title">{group.label}</span>
                                        <span className="acp-group__count">
                                            {group.rows.length} bill{group.rows.length === 1 ? "" : "s"}
                                        </span>
                                    </span>
                                    <span className="acl-amt">
                                        <Money value={group.total} />
                                    </span>
                                </div>
                                <ul>{group.rows.map(row)}</ul>
                            </li>
                        ))}
                        <li className="acp-tr acp-total acl-row">
                            <span className="acp-total__label acl-lead">
                                {filtered ? "Shown" : shownYear} · {shown.length} bill{shown.length === 1 ? "" : "s"}
                            </span>
                            <span className="acl-amt">
                                <Money value={shownTotal} />
                            </span>
                        </li>
                    </ul>
                )}
            </>
        );
    }

    return (
        <div className="acp-page">
            <AcHead
                icon={<CreditCardOutlined />}
                title="Bill payments"
                sub="Club spending, by what it was for"
                stats={
                    isLoading || isError
                        ? undefined
                        : [
                              {
                                  label: now.format("MMMM"),
                                  value: <Money value={header.monthTotal} />,
                                  tone: "gold",
                                  title: `Paid in ${now.format("MMMM YYYY")}`,
                              },
                              {
                                  label: `${now.year()} so far`,
                                  value: <Money value={header.yearTotal} />,
                                  title: `Paid since 1 January ${now.year()}`,
                              },
                              {
                                  label: "Biggest cost",
                                  value: header.top ? costTypeLabel(header.top[0]) : "—",
                                  title: header.top
                                      ? `${costTypeLabel(header.top[0])}: ৳${header.top[1].toLocaleString("en-US")} of ৳${header.yearTotal.toLocaleString("en-US")} this year`
                                      : undefined,
                              },
                          ]
                }
                actions={
                    <CustodianButton
                        canManage={canManage}
                        custodian={cash?.custodian}
                        label="Record payment"
                        why="Only a member who holds club cash can record a bill payment: it is paid out of their cash account."
                        onClick={openCreate}
                    />
                }
            />

            <section className="acp-panel club-rise">
                {!isLoading && !isError && payments.length > 0 && (
                    <div className="acp-toolbar">
                        <YearStepper year={shownYear} min={years.min} max={years.max} onChange={pickYear} />
                        {month !== null && (
                            <button
                                type="button"
                                className="acp-chip is-on"
                                onClick={() => setMonth(null)}
                                aria-label={`Showing ${dayjs().month(month).format("MMMM")} only. Show the whole year.`}
                            >
                                {dayjs().month(month).format("MMMM")}
                                <CloseOutlined className="acl-chip-x" />
                            </button>
                        )}
                        <FilterChips label="Filter by cost type" options={typeChips} value={type} onChange={setType} />
                        <div className="acp-toolbar__end">
                            <span className="acp-toolbar__count">
                                {shown.length} bill{shown.length === 1 ? "" : "s"}
                            </span>
                            <SearchBox value={search} onChange={setSearch} placeholder="Search bill, voucher, comment…" />
                        </div>
                    </div>
                )}
                {body}
            </section>

            {canManage && <BillPaymentFormModal open={modalOpen} editing={editing} cash={cash} onClose={closeModal} />}
        </div>
    );
}

export default AcBillPayment;
