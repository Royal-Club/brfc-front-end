import { ReactNode, useMemo } from "react";
import { PieChartOutlined } from "@ant-design/icons";
import { useGetAcBalanceSummaryListQuery } from "../../../state/features/account/accountSlice";
import { fmtMoney } from "../../../utils/acFormat";
import { AcHead, Balance, EmptyState, ErrorState, Money, SkeletonRows, balanceCheck } from "../AcKit";

/**
 * Debits, credits and the net balance for each account nature (Assets, Operating Income, Direct
 * Expenses…), largest turnover first, with bars to compare them at a glance.
 */
function AccountBalanceSummary() {
    const { data, isLoading, isError, refetch } = useGetAcBalanceSummaryListQuery(undefined, {
        refetchOnMountOrArgChange: true,
    });

    const rows = useMemo(
        () =>
            [...(data?.content ?? [])].sort(
                (a, b) => b.totalDebit + b.totalCredit - (a.totalDebit + a.totalCredit)
            ),
        [data]
    );
    const totalDebit = rows.reduce((sum, row) => sum + (row.totalDebit ?? 0), 0);
    const totalCredit = rows.reduce((sum, row) => sum + (row.totalCredit ?? 0), 0);
    const check = balanceCheck(totalDebit, totalCredit);
    // Bars are scaled to the largest single figure, debit or credit, so the two sides compare.
    const scale = Math.max(1, ...rows.map(row => Math.max(row.totalDebit ?? 0, row.totalCredit ?? 0)));

    const bar = (value: number, side: "dr" | "cr") => (
        <span className={`acs-bar acs-bar--${side}`} aria-hidden>
            <span style={{ width: `${Math.max(0, (value / scale) * 100)}%` }} />
        </span>
    );

    let body: ReactNode;
    if (isLoading) {
        body = <SkeletonRows rows={6} />;
    } else if (isError) {
        body = <ErrorState what="the balances summary" onRetry={refetch} />;
    } else if (rows.length === 0) {
        body = <EmptyState>No postings yet. Natures show here once a voucher is posted.</EmptyState>;
    } else {
        body = (
            <div role="table" aria-label="Balances by nature">
                <div className="acp-tr acp-thead acs-row" role="row">
                    <span role="columnheader">Nature</span>
                    <span role="columnheader" className="acs-cell">Debit</span>
                    <span role="columnheader" className="acs-cell">Credit</span>
                    <span role="columnheader" className="acp-r">
                        Net balance
                    </span>
                </div>
                {rows.map(row => (
                    <div key={row.accountType} className="acp-tr acp-tr--hover acs-row" role="row">
                        <span role="cell" className="acp-stack">
                            <span className="acp-name" title={row.accountType}>
                                {row.accountType}
                            </span>
                            <span className="acp-desc acs-mini">
                                Dr {fmtMoney(row.totalDebit)} · Cr {fmtMoney(row.totalCredit)}
                            </span>
                        </span>
                        <span role="cell" className="acs-cell">
                            <Money value={row.totalDebit} />
                            {bar(row.totalDebit, "dr")}
                        </span>
                        <span role="cell" className="acs-cell">
                            <Money value={row.totalCredit} />
                            {bar(row.totalCredit, "cr")}
                        </span>
                        <span role="cell" className="acp-r">
                            <Balance value={row.netBalance} />
                        </span>
                    </div>
                ))}
                <div className="acp-tr acp-total acs-row" role="row">
                    <span role="cell" className="acp-stack">
                        <span className="acp-total__label">Total</span>
                        <span className="acp-desc acs-mini">
                            Dr {fmtMoney(totalDebit)} · Cr {fmtMoney(totalCredit)}
                        </span>
                    </span>
                    <span role="cell" className="acs-cell">
                        <Money value={totalDebit} />
                    </span>
                    <span role="cell" className="acs-cell">
                        <Money value={totalCredit} />
                    </span>
                    <span role="cell" className="acp-r">
                        <Balance value={totalDebit - totalCredit} />
                    </span>
                </div>
            </div>
        );
    }

    return (
        <div className="acp-page">
            <AcHead
                icon={<PieChartOutlined />}
                title="Balances summary"
                sub="Totals for each account nature, largest first"
                stats={
                    isLoading || isError
                        ? undefined
                        : [
                              { label: "Natures", value: rows.length },
                              { label: "Total debit", value: <Money value={totalDebit} /> },
                              { label: "Total credit", value: <Money value={totalCredit} /> },
                              { label: "Books", value: check.label, tone: check.tone, title: check.title },
                          ]
                }
            />
            <section className="acp-panel club-rise">
                {!isLoading && !isError && rows.length > 0 && (
                    <div className="acp-toolbar">
                        <span className="acs-legend">
                            <span className="acs-key acs-key--dr" /> Debit
                            <span className="acs-key acs-key--cr" /> Credit
                        </span>
                        <span className="acp-toolbar__end acp-toolbar__count">Bars compare each figure with the largest</span>
                    </div>
                )}
                {body}
            </section>
        </div>
    );
}

export default AccountBalanceSummary;
