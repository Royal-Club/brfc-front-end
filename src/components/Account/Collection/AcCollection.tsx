import { ReactNode, useMemo, useState } from "react";
import { Tooltip } from "antd";
import { CloseOutlined, EditOutlined, WalletOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { useSelector } from "react-redux";
import IAcCollection from "../../../interfaces/IAcCollection";
import { selectLoginInfo } from "../../../state/slices/loginInfoSlice";
import { useGetAcCollectionsQuery } from "../../../state/features/account/accountSlice";
import { useGetMyCashInHandQuery } from "../../../state/features/account/myCashInHandSlice";
import { isAdmin } from "../../../utils/roleUtils";
import {
    AcHead,
    CustodianButton,
    EmptyState,
    ErrorState,
    Money,
    SearchBox,
    SkeletonRows,
    YearStepper,
    matchesQuery,
} from "../AcKit";
import MonthTiles, { MonthTotal, MonthUnit } from "../MonthTiles";
import CollectionFormModal, { playerIdsOf } from "./CollectionFormModal";

const PLAYERS_UNIT: MonthUnit = { one: "player", many: "players", short: "paid", joiner: "from" };

/** Faces shown on a row; the names beside them say how many more there are. */
const FACES_MAX = 3;

/** A row lists up to this many payers; past it, the first two show and the rest fold into "+n". */
const NAMES_MAX = 3;
const NAMES_FOLDED = 2;

interface MonthGroup {
    key: string;
    label: string;
    rows: IAcCollection[];
    total: number;
    players: number;
}

const monthKey = (value: string | Date) => dayjs(value).format("YYYY-MM");

interface Payer {
    id: number;
    name: string;
    photoUrl?: string;
}

const payersOf = (collection: IAcCollection): Payer[] =>
    collection.players?.length
        ? [...collection.players]
              .map(p => ({ id: p.id, name: p.name, photoUrl: p.photoUrl }))
              .sort((a, b) => a.name.localeCompare(b.name))
        : (collection.allPayersName ?? "")
              .split(",")
              .map(name => name.trim())
              .filter(Boolean)
              .map((name, i) => ({ id: -i - 1, name }));

/** "MA" for "Md. Alman Hossain", skipping the honorific so the initials say who it is. */
const initialsOf = (name: string) =>
    name
        .split(/\s+/)
        .filter(word => !/^md\.?$/i.test(word))
        .slice(0, 2)
        .map(word => word[0]?.toUpperCase() ?? "")
        .join("") || "?";

/**
 * Membership fees received: a strip of what came in for each month of the year, then the
 * collections themselves, grouped by the month they pay for.
 */
function AcCollection() {
    const loginInfo = useSelector(selectLoginInfo);
    const canManage = isAdmin(loginInfo.roles ?? []);

    const { data, isLoading, isError, refetch } = useGetAcCollectionsQuery();
    // Admins only: the endpoint is closed to players, and only an admin could act on the answer.
    const { data: cashData } = useGetMyCashInHandQuery(undefined, { skip: !canManage });
    const cash = cashData?.content;
    // The server pays a new collection into the recorder's own cash account, so only a member who
    // holds one can record. Editing keeps the original voucher's account, so any admin can correct.
    const canRecord = canManage && !!cash?.custodian;

    const [year, setYear] = useState<number | null>(null);
    const [month, setMonth] = useState<number | null>(null);
    const [search, setSearch] = useState("");
    const [expanded, setExpanded] = useState<Set<number>>(new Set());
    const [modalOpen, setModalOpen] = useState(false);
    /** The collection being corrected, or null when the modal records a new one. */
    const [editing, setEditing] = useState<IAcCollection | null>(null);

    // Newest first, as the server sends them: by id, which is the order they were recorded in.
    const collections = useMemo(() => data?.content ?? [], [data]);

    // Fixed for the visit, so the figures below don't shift under a page left open past midnight.
    const [now] = useState(() => dayjs());
    const years = useMemo(() => {
        const found = collections.map(c => dayjs(c.monthOfPayment).year());
        return { min: Math.min(now.year(), ...found), max: Math.max(now.year(), ...found) };
    }, [collections, now]);
    // This year until another is picked, unless this year has nothing and an earlier one does.
    const defaultYear = useMemo(() => {
        const withData = new Set(collections.map(c => dayjs(c.monthOfPayment).year()));
        if (withData.size === 0 || withData.has(now.year())) return now.year();
        return Math.max(...Array.from(withData));
    }, [collections, now]);
    const shownYear = year ?? defaultYear;

    // Header figures, always about now rather than the year being browsed.
    const header = useMemo(() => {
        const thisMonth = now.format("YYYY-MM");
        let monthTotal = 0;
        let yearTotal = 0;
        const paid = new Set<number>();
        for (const c of collections) {
            const paidFor = dayjs(c.monthOfPayment);
            if (paidFor.year() === now.year()) yearTotal += Number(c.totalAmount);
            if (paidFor.format("YYYY-MM") === thisMonth) {
                monthTotal += Number(c.totalAmount);
                playerIdsOf(c).forEach(id => paid.add(id));
            }
        }
        return { monthTotal, yearTotal, paid: paid.size };
    }, [collections, now]);

    const monthTotals = useMemo<MonthTotal[]>(() => {
        const totals = Array.from({ length: 12 }, () => ({ total: 0, ids: new Set<number>() }));
        for (const c of collections) {
            const paidFor = dayjs(c.monthOfPayment);
            if (paidFor.year() !== shownYear) continue;
            const slot = totals[paidFor.month()];
            slot.total += Number(c.totalAmount);
            playerIdsOf(c).forEach(id => slot.ids.add(id));
        }
        return totals.map(t => ({ total: t.total, count: t.ids.size }));
    }, [collections, shownYear]);

    const shown = useMemo(
        () =>
            collections.filter(c => {
                const paidFor = dayjs(c.monthOfPayment);
                return (
                    paidFor.year() === shownYear &&
                    (month === null || paidFor.month() === month) &&
                    matchesQuery(search, c.allPayersName, c.transactionId, c.voucherCode, c.description, c.totalAmount)
                );
            }),
        [collections, shownYear, month, search]
    );

    // Latest month first; inside a month, the latest received first.
    const groups = useMemo<MonthGroup[]>(() => {
        const byMonth = new Map<string, IAcCollection[]>();
        for (const c of shown) {
            const key = monthKey(c.monthOfPayment);
            byMonth.set(key, [...(byMonth.get(key) ?? []), c]);
        }
        return Array.from(byMonth.entries())
            .sort(([a], [b]) => b.localeCompare(a))
            .map(([key, rows]) => {
                const ids = new Set<number>();
                rows.forEach(r => playerIdsOf(r).forEach(id => ids.add(id)));
                return {
                    key,
                    label: dayjs(`${key}-01`).format("MMMM YYYY"),
                    rows: [...rows].sort((a, b) => dayjs(b.date).diff(dayjs(a.date)) || b.id - a.id),
                    total: rows.reduce((sum, r) => sum + Number(r.totalAmount), 0),
                    players: ids.size,
                };
            });
    }, [shown]);

    const shownTotal = groups.reduce((sum, g) => sum + g.total, 0);
    const filtered = month !== null || search.trim() !== "";

    const pickYear = (next: number) => {
        setYear(next);
        setMonth(null);
    };

    const toggleExpanded = (id: number) =>
        setExpanded(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });

    const openCreate = () => {
        setEditing(null);
        setModalOpen(true);
    };

    const openEdit = (collection: IAcCollection) => {
        setEditing(collection);
        setModalOpen(true);
    };

    const closeModal = () => {
        setModalOpen(false);
        setEditing(null);
    };

    /*
     * Cells marked acl-w only show on a wide panel, where each collection fits on one line with a
     * column per fact, in ledger order: date, references, who and why, then the figures. Cells
     * marked acl-m are the stacked versions of the same facts for a panel too narrow for that.
     * acPages.css switches between them.
     */
    const row = (c: IAcCollection) => {
        const payers = payersOf(c);
        const names = payers.map(p => p.name);
        const many = payers.length > 1;
        const folds = payers.length > NAMES_MAX;
        const isOpen = expanded.has(c.id);
        const received = dayjs(c.date);
        return (
            <li key={c.id} className="acp-tr acp-tr--hover acl-row">
                <span className="acl-date acl-c-date" title={`Received ${received.format("dddd, D MMMM YYYY")}`}>
                    <b>{received.format("DD")}</b> {received.format("MMM")}
                    <span className="acl-date__yr"> {received.format("YYYY")}</span>
                </span>
                <span className="acp-code acl-w" title="Transaction ID">
                    {c.transactionId}
                </span>
                <span className="acl-voucher acl-w" title="Receipt voucher">
                    {c.voucherCode ?? "—"}
                </span>
                <span className="acl-who">
                    <span className="acl-faces" aria-hidden>
                        {payers.slice(0, FACES_MAX).map(p => (
                            <span key={p.id} className="acl-face">
                                {p.photoUrl ? <img src={p.photoUrl} alt="" loading="lazy" /> : initialsOf(p.name)}
                            </span>
                        ))}
                    </span>
                    <span className="acp-stack acl-who__text">
                        <span className="acl-names">
                            <span className="acp-name acl-name" title={names.join(", ")}>
                                {(folds && !isOpen ? names.slice(0, NAMES_FOLDED) : names).join(", ") || "—"}
                            </span>
                            {folds && (
                                <button
                                    type="button"
                                    className="acl-more"
                                    aria-expanded={isOpen}
                                    onClick={() => toggleExpanded(c.id)}
                                >
                                    {isOpen ? "Less" : `+${names.length - NAMES_FOLDED}`}
                                </button>
                            )}
                        </span>
                        {c.description && (
                            <span className="acp-desc acl-m" title={c.description}>
                                {c.description}
                            </span>
                        )}
                        <span className="acl-mini">
                            {received.format("DD MMM")} · <span className="acp-code">{c.transactionId}</span>
                        </span>
                    </span>
                </span>
                <span className="acl-note acl-w" title={c.description || undefined}>
                    {c.description || <span className="acl-none">—</span>}
                </span>
                <span className="acl-num acl-w">
                    <Money value={Number(c.amount)} />
                </span>
                <span className="acl-num acl-count acl-w">{payers.length}</span>
                <span className="acp-stack acl-amt">
                    <Money value={Number(c.totalAmount)} className="acl-amt__total" />
                    {many && (
                        <span className="acl-amt__each acl-m">
                            {payers.length} × <Money value={Number(c.amount)} />
                        </span>
                    )}
                </span>
                <span className="acp-stack acl-ref acl-m">
                    <span className="acp-code" title="Transaction ID">
                        {c.transactionId}
                    </span>
                    <span className="acl-voucher" title="Receipt voucher">
                        {c.voucherCode ?? "No voucher"}
                    </span>
                </span>
                {canManage && (
                    <span className="acp-actions">
                        <Tooltip title="Edit collection">
                            <button
                                type="button"
                                className="acp-icon-btn"
                                aria-label={`Edit collection ${c.transactionId}`}
                                onClick={() => openEdit(c)}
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
        body = <ErrorState what="collections" onRetry={refetch} />;
    } else if (collections.length === 0) {
        body = (
            <EmptyState
                action={
                    canRecord ? (
                        <button type="button" className="acp-btn" onClick={openCreate}>
                            Record the first collection
                        </button>
                    ) : undefined
                }
            >
                No collections recorded yet.
            </EmptyState>
        );
    } else {
        body = (
            <>
                <MonthTiles
                    title="Collected by month"
                    year={shownYear}
                    months={monthTotals}
                    unit={PLAYERS_UNIT}
                    selected={month}
                    onSelect={setMonth}
                />
                {groups.length === 0 ? (
                    <EmptyState
                        action={
                            filtered ? (
                                <button
                                    type="button"
                                    className="acp-btn"
                                    onClick={() => {
                                        setMonth(null);
                                        setSearch("");
                                    }}
                                >
                                    Show all of {shownYear}
                                </button>
                            ) : undefined
                        }
                    >
                        {search.trim()
                            ? `No collections in ${month === null ? shownYear : dayjs().year(shownYear).month(month).format("MMMM YYYY")} match "${search.trim()}".`
                            : month !== null
                            ? `Nothing collected for ${dayjs().year(shownYear).month(month).format("MMMM YYYY")}.`
                            : `Nothing collected for ${shownYear}.`}
                    </EmptyState>
                ) : (
                    <ul className={`acl-list${canManage ? " acl-list--edit" : ""}`}>
                        <li className="acp-tr acp-thead acl-row" aria-hidden>
                            <span className="acl-c-date">Received</span>
                            <span className="acl-w">TrxID</span>
                            <span className="acl-w">Voucher</span>
                            <span>Paid by</span>
                            <span className="acl-w">Comment</span>
                            <span className="acl-w acp-r">Rate</span>
                            <span className="acl-w acp-r">Players</span>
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
                                            {group.players} player{group.players === 1 ? "" : "s"} · {group.rows.length}{" "}
                                            collection{group.rows.length === 1 ? "" : "s"}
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
                                {filtered ? "Shown" : shownYear} · {shown.length} collection{shown.length === 1 ? "" : "s"}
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
                icon={<WalletOutlined />}
                title="Collections"
                sub="Membership fees, by the month paid for"
                stats={
                    isLoading || isError
                        ? undefined
                        : [
                              {
                                  label: now.format("MMMM"),
                                  value: <Money value={header.monthTotal} />,
                                  tone: "gold",
                                  title: `Collected for ${now.format("MMMM YYYY")}`,
                              },
                              {
                                  label: "Players paid",
                                  value: header.paid,
                                  title: `Players with a collection for ${now.format("MMMM YYYY")}`,
                              },
                              {
                                  label: `${now.year()} so far`,
                                  value: <Money value={header.yearTotal} />,
                                  title: `Collected for the months of ${now.year()}`,
                              },
                          ]
                }
                actions={
                    <CustodianButton
                        canManage={canManage}
                        custodian={cash?.custodian}
                        label="Record collection"
                        why="Only a member who holds club cash can record a collection: the money goes into their cash account."
                        onClick={openCreate}
                    />
                }
            />

            <section className="acp-panel club-rise">
                {!isLoading && !isError && collections.length > 0 && (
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
                        <div className="acp-toolbar__end">
                            <span className="acp-toolbar__count">
                                {shown.length} collection{shown.length === 1 ? "" : "s"}
                            </span>
                            <SearchBox value={search} onChange={setSearch} placeholder="Search player, TrxID, voucher…" />
                        </div>
                    </div>
                )}
                {body}
            </section>

            {canManage && (
                <CollectionFormModal
                    open={modalOpen}
                    editing={editing}
                    collections={collections}
                    cashAccountName={cash?.accountName}
                    onClose={closeModal}
                />
            )}
        </div>
    );
}

export default AcCollection;
