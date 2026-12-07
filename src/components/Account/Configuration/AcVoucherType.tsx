import { ReactNode, useMemo } from "react";
import { FileTextOutlined } from "@ant-design/icons";
import { useGetAcVoucherTypeListQuery } from "../../../state/features/account/accountSlice";
import { AcHead, EmptyState, ErrorState, SkeletonRows } from "../AcKit";

/** The kinds of voucher the club posts: payment, receipt, transfer and supporting. Read-only. */
function AcVoucherType() {
    const { data, isLoading, isError, refetch } = useGetAcVoucherTypeListQuery();

    // The default first, then by alias.
    const types = useMemo(
        () =>
            [...(data?.content ?? [])].sort(
                (a, b) => Number(!!b.default) - Number(!!a.default) || (a.alias ?? "").localeCompare(b.alias ?? "")
            ),
        [data]
    );
    const fallback = types.find(type => type.default);

    let body: ReactNode;
    if (isLoading) {
        body = <SkeletonRows rows={4} />;
    } else if (isError) {
        body = <ErrorState what="voucher types" onRetry={refetch} />;
    } else if (types.length === 0) {
        body = <EmptyState>No voucher types set up.</EmptyState>;
    } else {
        body = (
            <ul className="avt-list">
                {types.map(type => (
                    <li key={type.id} className="acp-tr acp-tr--hover avt-row">
                        <span className="avt-alias" aria-label={`Alias ${type.alias || "none"}`}>
                            {type.alias || "—"}
                        </span>
                        <span className="acp-stack">
                            <span className="avt-name-line">
                                <span className="acp-name" title={type.name}>
                                    {type.name}
                                </span>
                                {type.default && <span className="acp-tag acp-tag--gold">Default</span>}
                            </span>
                            <span className="acp-desc avt-desc" title={type.description}>
                                {type.description || "No description."}
                            </span>
                        </span>
                    </li>
                ))}
            </ul>
        );
    }

    return (
        <div className="acp-page">
            <AcHead
                icon={<FileTextOutlined />}
                title="Voucher types"
                sub="The kinds of voucher postings are made on"
                stats={
                    isLoading || isError
                        ? undefined
                        : [
                              { label: "Types", value: types.length },
                              ...(fallback
                                  ? [{ label: "Default", value: `${fallback.alias} · ${fallback.name}`, tone: "gold" as const }]
                                  : []),
                          ]
                }
            />
            <section className="acp-panel club-rise">{body}</section>
        </div>
    );
}

export default AcVoucherType;
