import { ReactNode, useMemo, useState } from "react";
import { AccountBookOutlined } from "@ant-design/icons";
import IAccountsReport from "../../../interfaces/IAccountsReport";
import { useGetAcReportListQuery } from "../../../state/features/account/accountSlice";
import { fmtMoney } from "../../../utils/acFormat";
import {
    AcHead,
    Balance,
    ChipOption,
    EmptyState,
    ErrorState,
    FilterChips,
    Money,
    NATURE_META,
    NATURE_ORDER,
    NatureType,
    SearchBox,
    SkeletonRows,
    TypePill,
    balanceCheck,
    matchesQuery,
    natureKey,
} from "../AcKit";

type Filter = "ALL" | NatureType;

interface Group {
    key: NatureType | "OTHER";
    rows: IAccountsReport[];
    debit: number;
    credit: number;
}

const sum = (rows: IAccountsReport[], pick: (row: IAccountsReport) => number) =>
    rows.reduce((total, row) => total + (pick(row) ?? 0), 0);

const byCode = (a: IAccountsReport, b: IAccountsReport) =>
    String(a.accountCode).localeCompare(String(b.accountCode), undefined, { numeric: true });

/**
 * Every account with postings, with its debits, credits and balance: a trial balance. Grouped by
 * nature so assets, liabilities, income and expenses each get a subtotal.
 */
function AccountsReport() {
    const { data, isLoading, isError, refetch } = useGetAcReportListQuery(undefined, {
        refetchOnMountOrArgChange: true,
    });
    const [filter, setFilter] = useState<Filter>("ALL");
    const [search, setSearch] = useState("");

    const accounts = useMemo(() => data?.content ?? [], [data]);
    const totalDebit = sum(accounts, row => row.totalDebit);
    const totalCredit = sum(accounts, row => row.totalCredit);
    const check = balanceCheck(totalDebit, totalCredit);

    const countOf = (type: NatureType) => accounts.filter(row => natureKey(row.accountType) === type).length;
    const chipOptions: ChipOption<Filter>[] = [
        { key: "ALL", label: "All", count: accounts.length },
        ...NATURE_ORDER.filter(type => countOf(type) > 0).map(type => ({
            key: type,
            label: NATURE_META[type].plural,
            count: countOf(type),
            nature: type,
        })),
    ];

    const groups = useMemo<Group[]>(() => {
        const shown = accounts.filter(
            row =>
                (filter === "ALL" || natureKey(row.accountType) === filter) &&
                matchesQuery(search, row.accountName, row.accountCode)
        );
        const keys: Array<NatureType | "OTHER"> = [...NATURE_ORDER, "OTHER"];
        return keys
            .map(key => {
                const rows = shown
                    .filter(row => (natureKey(row.accountType) ?? "OTHER") === key)
                    .sort(byCode);
                return { key, rows, debit: sum(rows, row => row.totalDebit), credit: sum(rows, row => row.totalCredit) };
            })
            .filter(group => group.rows.length > 0);
    }, [accounts, filter, search]);

    const shownRows = groups.reduce((n, group) => n + group.rows.length, 0);
    const shownDebit = groups.reduce((total, group) => total + group.debit, 0);
    const shownCredit = groups.reduce((total, group) => total + group.credit, 0);
    const isFiltered = filter !== "ALL" || search.trim() !== "";

    const head = (
        <AcHead
            icon={<AccountBookOutlined />}
            title="Accounts report"
            sub="Debits, credits and the balance of every account with postings"
            stats={
                isLoading || isError
                    ? undefined
                    : [
                          { label: "Accounts", value: accounts.length },
                          { label: "Total debit", value: <Money value={totalDebit} /> },
                          { label: "Total credit", value: <Money value={totalCredit} /> },
                          { label: "Books", value: check.label, tone: check.tone, title: check.title },
                      ]
            }
        />
    );

    let body: ReactNode;
    if (isLoading) {
        body = <SkeletonRows rows={8} />;
    } else if (isError) {
        body = <ErrorState what="the accounts report" onRetry={refetch} />;
    } else if (accounts.length === 0) {
        body = <EmptyState>No postings yet. Accounts show here once a voucher is posted to them.</EmptyState>;
    } else if (shownRows === 0) {
        body = (
            <EmptyState
                action={
                    <button
                        type="button"
                        className="acp-btn"
                        onClick={() => {
                            setFilter("ALL");
                            setSearch("");
                        }}
                    >
                        Clear filters
                    </button>
                }
            >
                No accounts match.
            </EmptyState>
        );
    } else {
        body = (
            <div role="table" aria-label="Accounts">
                <div className="acp-tr acp-thead acr-row" role="row">
                    <span role="columnheader" className="acr-codecol">Code</span>
                    <span role="columnheader">Account</span>
                    <span role="columnheader" className="acp-r acr-num">Debit</span>
                    <span role="columnheader" className="acp-r acr-num">Credit</span>
                    <span role="columnheader" className="acp-r">Balance</span>
                </div>
                {groups.map(group => {
                    const meta = group.key === "OTHER" ? undefined : NATURE_META[group.key];
                    return (
                        <div key={group.key} role="rowgroup">
                            <div className="acp-tr acp-group acr-row" role="row">
                                <span role="cell" className="acp-group__name acr-span2">
                                    {meta ? <TypePill type={group.key} plural /> : <span className="acp-type">Other</span>}
                                    <span className="acp-group__count">
                                        {group.rows.length} {group.rows.length === 1 ? "account" : "accounts"}
                                    </span>
                                </span>
                                <span role="cell" className="acp-r acr-num">
                                    <Money value={group.debit} />
                                </span>
                                <span role="cell" className="acp-r acr-num">
                                    <Money value={group.credit} />
                                </span>
                                <span role="cell" className="acp-r">
                                    <Balance value={group.debit - group.credit} />
                                </span>
                            </div>
                            {group.rows.map(row => (
                                <div key={row.accountId} className="acp-tr acp-tr--hover acr-row" role="row">
                                    <span role="cell" className="acp-code acr-codecol">
                                        {row.accountCode}
                                    </span>
                                    <span role="cell" className="acp-stack">
                                        <span className="acp-name" title={row.accountName}>
                                            {row.accountName}
                                        </span>
                                        {/* Narrow screens drop the debit and credit columns; they move here. */}
                                        <span className="acp-desc acr-mini">
                                            <span className="acp-code">{row.accountCode}</span> · Dr {fmtMoney(row.totalDebit)} · Cr{" "}
                                            {fmtMoney(row.totalCredit)}
                                        </span>
                                    </span>
                                    <span role="cell" className="acp-r acr-num">
                                        <Money value={row.totalDebit} />
                                    </span>
                                    <span role="cell" className="acp-r acr-num">
                                        <Money value={row.totalCredit} />
                                    </span>
                                    <span role="cell" className="acp-r">
                                        <Balance
                                            value={row.balance}
                                            normal={meta?.normal}
                                            kind={meta ? `an ${meta.label.toLowerCase()} account` : undefined}
                                        />
                                    </span>
                                </div>
                            ))}
                        </div>
                    );
                })}
                <div className="acp-tr acp-total acr-row" role="row">
                    <span role="cell" className="acp-stack acr-span2">
                        <span className="acp-total__label">{isFiltered ? `Total of ${shownRows} shown` : "Total"}</span>
                        <span className="acp-desc acr-mini">
                            Dr {fmtMoney(shownDebit)} · Cr {fmtMoney(shownCredit)}
                        </span>
                    </span>
                    <span role="cell" className="acp-r acr-num">
                        <Money value={shownDebit} />
                    </span>
                    <span role="cell" className="acp-r acr-num">
                        <Money value={shownCredit} />
                    </span>
                    <span role="cell" className="acp-r">
                        <Balance value={shownDebit - shownCredit} />
                    </span>
                </div>
            </div>
        );
    }

    return (
        <div className="acp-page">
            {head}
            <section className="acp-panel club-rise">
                {!isLoading && !isError && accounts.length > 0 && (
                    <div className="acp-toolbar">
                        <FilterChips label="Filter by nature" options={chipOptions} value={filter} onChange={setFilter} />
                        <div className="acp-toolbar__end">
                            <SearchBox value={search} onChange={setSearch} placeholder="Search account or code…" />
                        </div>
                    </div>
                )}
                {body}
            </section>
        </div>
    );
}

export default AccountsReport;
