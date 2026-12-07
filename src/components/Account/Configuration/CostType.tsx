import { ReactNode, useMemo, useState } from "react";
import { Button, Popconfirm, Switch, Tooltip, message } from "antd";
import { DeleteOutlined, EditOutlined, PlusOutlined, TagsOutlined } from "@ant-design/icons";
import ICostType from "../../../interfaces/ICostType";
import {
    useDeleteCostTypeMutation,
    useGetCostTypeListQuery,
    useUpdateCostTypeStatusMutation,
} from "../../../state/features/account/accountSlice";
import { AcHead, ChipOption, EmptyState, ErrorState, FilterChips, SearchBox, SkeletonRows, matchesQuery } from "../AcKit";
import CostTypeFormModal from "./CostTypeFormModal";

type Filter = "ALL" | "ACTIVE" | "INACTIVE";

/** "12 bill payments · 3 monthly costs", leaving out whichever side is zero. */
const usageSummary = (record: ICostType): string => {
    const parts: string[] = [];
    if (record.billPaymentCount > 0) {
        parts.push(`${record.billPaymentCount} bill payment${record.billPaymentCount === 1 ? "" : "s"}`);
    }
    if (record.monthlyCostCount > 0) {
        parts.push(`${record.monthlyCostCount} monthly cost${record.monthlyCostCount === 1 ? "" : "s"}`);
    }
    return parts.join(" · ");
};

/** What spending is filed under, and the expense account each kind posts to. */
function CostType() {
    const { data, isLoading, isError, refetch } = useGetCostTypeListQuery();
    const [updateCostTypeStatus] = useUpdateCostTypeStatusMutation();
    const [deleteCostType] = useDeleteCostTypeMutation();

    const [filter, setFilter] = useState<Filter>("ALL");
    const [search, setSearch] = useState("");
    const [modalOpen, setModalOpen] = useState(false);
    /** The row being edited, or null when the modal is adding a new type. */
    const [editing, setEditing] = useState<ICostType | null>(null);
    /** Id of the row whose status switch is mid-flight, so only that switch shows a spinner. */
    const [togglingId, setTogglingId] = useState<number | null>(null);
    const [messageApi, messageContext] = message.useMessage();

    const costTypes = useMemo(
        () => [...(data?.content ?? [])].sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name)),
        [data]
    );
    const activeCount = costTypes.filter(type => type.active).length;
    const inUseCount = costTypes.filter(type => type.inUse).length;

    const chipOptions: ChipOption<Filter>[] = [
        { key: "ALL", label: "All", count: costTypes.length },
        { key: "ACTIVE", label: "Active", count: activeCount },
        { key: "INACTIVE", label: "Inactive", count: costTypes.length - activeCount },
    ];

    const shown = costTypes.filter(
        type =>
            (filter === "ALL" || (filter === "ACTIVE" ? type.active : !type.active)) &&
            matchesQuery(search, type.name, type.description, type.chartName)
    );

    const openCreate = () => {
        setEditing(null);
        setModalOpen(true);
    };

    const openEdit = (record: ICostType) => {
        setEditing(record);
        setModalOpen(true);
    };

    const closeModal = () => {
        setModalOpen(false);
        setEditing(null);
    };

    // Failures are already reported by the API layer; these only confirm what worked.
    const handleToggleStatus = async (record: ICostType, isActive: boolean) => {
        setTogglingId(record.id);
        try {
            await updateCostTypeStatus({ id: record.id, isActive }).unwrap();
            messageApi.success(`${record.name} is now ${isActive ? "active" : "inactive"}`);
        } catch {
            // Shown by the API layer.
        } finally {
            setTogglingId(null);
        }
    };

    const handleDelete = async (record: ICostType) => {
        try {
            await deleteCostType(record.id).unwrap();
            messageApi.success(`Deleted ${record.name}`);
        } catch {
            // Shown by the API layer.
        }
    };

    const row = (record: ICostType) => (
        <li key={record.id} className={`acp-tr acp-tr--hover act-row${record.active ? "" : " act-row--off"}`}>
            <span className="acp-stack act-main">
                <span className="act-name-line">
                    <span className="act-name" title={record.name}>
                        {record.name}
                    </span>
                    {!record.active && <span className="acp-tag acp-tag--off">Inactive</span>}
                </span>
                <span className="acp-desc" title={record.description}>
                    {record.description || "No description."}
                </span>
            </span>
            <span className="acp-stack act-account">
                <span className="act-label">Posts to</span>
                <span className="act-account__name" title={record.chartName}>
                    {record.chartName || "—"}
                </span>
            </span>
            <span className="acp-stack act-usage">
                <span className="act-label">Used by</span>
                <span className={record.inUse ? "act-usage__text" : "acp-faint"}>
                    {record.inUse ? usageSummary(record) || "In use" : "Nothing yet"}
                </span>
            </span>
            <span className="act-status">
                <Tooltip title={record.active ? "Active: offered on new payments" : "Inactive: kept off new payments"}>
                    <Switch
                        size="small"
                        checked={record.active}
                        loading={togglingId === record.id}
                        onChange={checked => handleToggleStatus(record, checked)}
                        aria-label={`${record.name} is ${record.active ? "active" : "inactive"}`}
                    />
                </Tooltip>
            </span>
            <span className="acp-actions">
                <Tooltip title="Edit cost type">
                    <button type="button" className="acp-icon-btn" aria-label={`Edit ${record.name}`} onClick={() => openEdit(record)}>
                        <EditOutlined />
                    </button>
                </Tooltip>
                {/* A type already recorded against can't go without orphaning that spending, so the
                    button says to switch it off instead, rather than leaving that to a server error. */}
                <Tooltip
                    title={
                        record.inUse
                            ? "In use, so it can't be deleted. Switch it off to keep it off new payments."
                            : "Delete cost type"
                    }
                >
                    {/* The span carries the tooltip: a disabled button swallows the hover. */}
                    <span className="act-delete">
                        <Popconfirm
                            title={`Delete ${record.name}?`}
                            description="This can't be undone."
                            okText="Delete"
                            okButtonProps={{ danger: true }}
                            cancelText="Cancel"
                            disabled={record.inUse}
                            onConfirm={() => handleDelete(record)}
                        >
                            <button
                                type="button"
                                className="acp-icon-btn acp-icon-btn--danger"
                                aria-label={`Delete ${record.name}`}
                                disabled={record.inUse}
                            >
                                <DeleteOutlined />
                            </button>
                        </Popconfirm>
                    </span>
                </Tooltip>
            </span>
        </li>
    );

    let body: ReactNode;
    if (isLoading) {
        body = <SkeletonRows rows={6} />;
    } else if (isError) {
        body = <ErrorState what="cost types" onRetry={refetch} />;
    } else if (costTypes.length === 0) {
        body = (
            <EmptyState
                action={
                    <button type="button" className="acp-btn" onClick={openCreate}>
                        Add the first cost type
                    </button>
                }
            >
                No cost types yet.
            </EmptyState>
        );
    } else if (shown.length === 0) {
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
                No cost types match.
            </EmptyState>
        );
    } else {
        body = <ul className="act-list">{shown.map(row)}</ul>;
    }

    return (
        <div className="acp-page">
            {messageContext}
            <AcHead
                icon={<TagsOutlined />}
                title="Cost types"
                sub="What spending is filed under, and the account it posts to"
                stats={
                    isLoading || isError
                        ? undefined
                        : [
                              { label: "Types", value: costTypes.length },
                              { label: "Active", value: activeCount, tone: "good" },
                              { label: "In use", value: inUseCount },
                          ]
                }
                actions={
                    <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
                        Add cost type
                    </Button>
                }
            />
            <section className="acp-panel club-rise">
                {!isLoading && !isError && costTypes.length > 0 && (
                    <div className="acp-toolbar">
                        <FilterChips label="Filter by status" options={chipOptions} value={filter} onChange={setFilter} />
                        <div className="acp-toolbar__end">
                            <SearchBox value={search} onChange={setSearch} placeholder="Search type or account…" />
                        </div>
                    </div>
                )}
                {body}
            </section>

            {/* The list refreshes itself: saving invalidates the `costType` tag. */}
            <CostTypeFormModal open={modalOpen} editing={editing} onClose={closeModal} />
        </div>
    );
}

export default CostType;
