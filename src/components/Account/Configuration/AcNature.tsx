import { ReactNode, useMemo, useState } from "react";
import { ApartmentOutlined } from "@ant-design/icons";
import IAcNature from "../../../interfaces/IAcNature";
import { useGetAcNatureListQuery } from "../../../state/features/account/accountSlice";
import {
    AcHead,
    ChipOption,
    EmptyState,
    ErrorState,
    FilterChips,
    NATURE_META,
    NATURE_ORDER,
    NatureType,
    SearchBox,
    SkeletonRows,
    TypePill,
    matchesQuery,
    natureKey,
} from "../AcKit";

type Filter = "ALL" | NatureType;

/** How accounts are classified. Read-only: every account in the chart belongs to one. */
function AcNature() {
    const { data, isLoading, isError, refetch } = useGetAcNatureListQuery();
    const [filter, setFilter] = useState<Filter>("ALL");
    const [search, setSearch] = useState("");

    const natures = useMemo(() => data?.content ?? [], [data]);
    const countOf = (type: NatureType) => natures.filter(nature => natureKey(nature.type) === type).length;
    const chipOptions: ChipOption<Filter>[] = [
        { key: "ALL", label: "All", count: natures.length },
        ...NATURE_ORDER.filter(type => countOf(type) > 0).map(type => ({
            key: type,
            label: NATURE_META[type].plural,
            count: countOf(type),
            nature: type,
        })),
    ];

    const groups = useMemo(() => {
        const shown = natures.filter(
            nature =>
                (filter === "ALL" || natureKey(nature.type) === filter) &&
                matchesQuery(search, nature.name, nature.code, nature.description)
        );
        return NATURE_ORDER.map(type => ({
            type,
            rows: shown.filter(nature => natureKey(nature.type) === type).sort((a, b) => a.code - b.code),
        })).filter(group => group.rows.length > 0);
    }, [natures, filter, search]);
    const shownCount = groups.reduce((n, group) => n + group.rows.length, 0);

    const row = (nature: IAcNature) => (
        <li key={nature.id} className="acp-tr acp-tr--hover anr-row">
            <span className="acp-code">{nature.code}</span>
            <span className="acp-stack">
                <span className="acp-name" title={nature.name}>
                    {nature.name}
                </span>
                {nature.description && (
                    <span className="acp-desc" title={nature.description}>
                        {nature.description}
                    </span>
                )}
            </span>
        </li>
    );

    let body: ReactNode;
    if (isLoading) {
        body = <SkeletonRows rows={8} />;
    } else if (isError) {
        body = <ErrorState what="account natures" onRetry={refetch} />;
    } else if (natures.length === 0) {
        body = <EmptyState>No natures set up.</EmptyState>;
    } else if (shownCount === 0) {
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
                No natures match.
            </EmptyState>
        );
    } else {
        body = groups.map(group => (
            <div key={group.type}>
                <div className="acp-tr acp-group anr-group">
                    <span className="acp-group__name">
                        <TypePill type={group.type} plural />
                        <span className="acp-group__count">
                            {group.rows.length} {group.rows.length === 1 ? "nature" : "natures"}
                        </span>
                    </span>
                    <span className="acp-group__count">
                        Normally a {NATURE_META[group.type].normal === "Dr" ? "debit" : "credit"} balance
                    </span>
                </div>
                <ul className="anr-list">{group.rows.map(row)}</ul>
            </div>
        ));
    }

    return (
        <div className="acp-page">
            <AcHead
                icon={<ApartmentOutlined />}
                title="Account natures"
                sub="How accounts are classified; every account in the chart belongs to one"
                stats={
                    isLoading || isError
                        ? undefined
                        : [{ label: "Natures", value: natures.length }]
                }
            />
            <section className="acp-panel club-rise">
                {!isLoading && !isError && natures.length > 0 && (
                    <div className="acp-toolbar">
                        <FilterChips label="Filter by type" options={chipOptions} value={filter} onChange={setFilter} />
                        <div className="acp-toolbar__end">
                            <SearchBox value={search} onChange={setSearch} placeholder="Search name or code…" />
                        </div>
                    </div>
                )}
                {body}
            </section>
        </div>
    );
}

export default AcNature;
