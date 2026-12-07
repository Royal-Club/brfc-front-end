import { FC, ReactNode, useMemo } from "react";
import { CheckCircleFilled, ExclamationCircleFilled, ProfileOutlined } from "@ant-design/icons";
import IBalanceSheetReport from "../../../interfaces/IBalanceSheetReport";
import { useGetAcBalanceSheetListQuery } from "../../../state/features/account/accountSlice";
import { fmtMoney } from "../../../utils/acFormat";
import {
    AcHead,
    Balance,
    EmptyState,
    ErrorState,
    Money,
    NATURE_META,
    NATURE_ORDER,
    NatureType,
    SkeletonRows,
    TypePill,
    balanceCheck,
    isZero,
    natureKey,
} from "../AcKit";

/** A statement line: a label, its figure, and whether it is taken away from the lines above. */
const Line: FC<{ label: string; value: number; less?: boolean; result?: boolean; tone?: "good" | "bad" }> = ({
    label,
    value,
    less,
    result,
    tone,
}) => (
    <div className={`abs-line${result ? " abs-line--result" : ""}${tone ? ` abs-line--${tone}` : ""}`}>
        <dt>{label}</dt>
        <dd>
            {(less || value < 0) && !isZero(value) && <span className="abs-less">−</span>}
            <Money value={Math.abs(value)} />
        </dd>
    </div>
);

/**
 * The club's position and results from every posting to date: what it owns less what it owes, and
 * what came in less what went out. The two agree when the books balance.
 */
function AccountBalanceSheet() {
    const { data, isLoading, isError, refetch } = useGetAcBalanceSheetListQuery(undefined, {
        refetchOnMountOrArgChange: true,
    });

    const byType = useMemo(() => {
        const map: Partial<Record<NatureType, IBalanceSheetReport>> = {};
        (data?.content ?? []).forEach(row => {
            const key = natureKey(row.natureType);
            if (key) map[key] = row;
        });
        return map;
    }, [data]);
    const rows = useMemo(
        () =>
            [...(data?.content ?? [])].sort(
                (a, b) =>
                    NATURE_ORDER.indexOf(natureKey(a.natureType) ?? "EXPENSE") -
                    NATURE_ORDER.indexOf(natureKey(b.natureType) ?? "EXPENSE")
            ),
        [data]
    );

    // Balances come as debits less credits; liabilities and income normally sit on the credit side,
    // so their figures are flipped to read as positive amounts.
    const balanceOf = (type: NatureType) => byType[type]?.balance ?? 0;
    const assets = balanceOf("ASSET");
    const liabilities = -balanceOf("LIABILITY");
    const income = -balanceOf("INCOME");
    const expenses = balanceOf("EXPENSE");
    const netAssets = assets - liabilities;
    const surplus = income - expenses;

    const totalDebit = rows.reduce((sum, row) => sum + (row.totalDebit ?? 0), 0);
    const totalCredit = rows.reduce((sum, row) => sum + (row.totalCredit ?? 0), 0);
    const check = balanceCheck(totalDebit, totalCredit);
    const agrees = isZero(netAssets - surplus);

    let body: ReactNode;
    if (isLoading) {
        body = (
            <section className="acp-panel">
                <SkeletonRows rows={6} />
            </section>
        );
    } else if (isError) {
        body = (
            <section className="acp-panel">
                <ErrorState what="the balance sheet" onRetry={refetch} />
            </section>
        );
    } else if (rows.length === 0) {
        body = (
            <section className="acp-panel">
                <EmptyState>No postings yet. The balance sheet fills in once a voucher is posted.</EmptyState>
            </section>
        );
    } else {
        body = (
            <>
                <div className="abs-statements club-rise">
                    <section className="acp-panel abs-statement">
                        <h2 className="acp-panel__title">Financial position</h2>
                        <dl className="abs-lines">
                            <Line label="Assets" value={assets} />
                            <Line label="Less liabilities" value={liabilities} less />
                            <Line label="Net assets" value={netAssets} result tone={netAssets < 0 ? "bad" : undefined} />
                        </dl>
                    </section>
                    <section className="acp-panel abs-statement">
                        <h2 className="acp-panel__title">Income and expenditure</h2>
                        <dl className="abs-lines">
                            <Line label="Income" value={income} />
                            <Line label="Less expenses" value={expenses} less />
                            <Line
                                label={surplus < 0 ? "Deficit" : "Surplus"}
                                value={Math.abs(surplus)}
                                result
                                tone={surplus < 0 ? "bad" : "good"}
                            />
                        </dl>
                    </section>
                    <div className={`abs-check abs-check--${agrees ? "ok" : "off"}`}>
                        {agrees ? <CheckCircleFilled /> : <ExclamationCircleFilled />}
                        {agrees
                            ? "Net assets equal the surplus, so the books balance."
                            : `Net assets and the ${surplus < 0 ? "deficit" : "surplus"} differ by ৳${fmtMoney(Math.abs(netAssets - surplus))}: some postings don't balance.`}
                    </div>
                </div>

                <section className="acp-panel club-rise">
                    <div role="table" aria-label="Balances by nature">
                        <div className="acp-tr acp-thead abs-row" role="row">
                            <span role="columnheader">Nature</span>
                            <span role="columnheader" className="acp-r abs-num">
                                Debit
                            </span>
                            <span role="columnheader" className="acp-r abs-num">
                                Credit
                            </span>
                            <span role="columnheader" className="acp-r">
                                Balance
                            </span>
                        </div>
                        {rows.map(row => {
                            const key = natureKey(row.natureType);
                            const meta = key ? NATURE_META[key] : undefined;
                            return (
                                <div key={row.natureType} className="acp-tr acp-tr--hover abs-row" role="row">
                                    <span role="cell" className="acp-stack">
                                        <span>
                                            <TypePill type={row.natureType} plural />
                                        </span>
                                        <span className="acp-desc abs-mini">
                                            Dr {fmtMoney(row.totalDebit)} · Cr {fmtMoney(row.totalCredit)}
                                        </span>
                                    </span>
                                    <span role="cell" className="acp-r abs-num">
                                        <Money value={row.totalDebit} />
                                    </span>
                                    <span role="cell" className="acp-r abs-num">
                                        <Money value={row.totalCredit} />
                                    </span>
                                    <span role="cell" className="acp-r">
                                        <Balance
                                            value={row.balance}
                                            normal={meta?.normal}
                                            kind={meta ? meta.plural.toLowerCase() : undefined}
                                        />
                                    </span>
                                </div>
                            );
                        })}
                        <div className="acp-tr acp-total abs-row" role="row">
                            <span role="cell" className="acp-stack">
                                <span className="acp-total__label">Total</span>
                                <span className="acp-desc abs-mini">
                                    Dr {fmtMoney(totalDebit)} · Cr {fmtMoney(totalCredit)}
                                </span>
                            </span>
                            <span role="cell" className="acp-r abs-num">
                                <Money value={totalDebit} />
                            </span>
                            <span role="cell" className="acp-r abs-num">
                                <Money value={totalCredit} />
                            </span>
                            <span role="cell" className="acp-r">
                                <Balance value={totalDebit - totalCredit} />
                            </span>
                        </div>
                    </div>
                </section>
            </>
        );
    }

    return (
        <div className="acp-page">
            <AcHead
                icon={<ProfileOutlined />}
                title="Balance sheet"
                sub="All postings to date"
                stats={
                    isLoading || isError || rows.length === 0
                        ? undefined
                        : [
                              { label: "Net assets", value: <Money value={netAssets} />, tone: netAssets < 0 ? "bad" : undefined },
                              {
                                  label: surplus < 0 ? "Deficit" : "Surplus",
                                  value: <Money value={Math.abs(surplus)} />,
                                  tone: surplus < 0 ? "bad" : "good",
                              },
                              { label: "Books", value: check.label, tone: check.tone, title: check.title },
                          ]
                }
            />
            {body}
        </div>
    );
}

export default AccountBalanceSheet;
