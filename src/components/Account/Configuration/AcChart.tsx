import { CSSProperties, ReactNode, useMemo, useState } from "react";
import { Button, Form, Input, Modal, Select, Tooltip, message } from "antd";
import { ClusterOutlined, EditOutlined, PlusOutlined } from "@ant-design/icons";
import IAcChart from "../../../interfaces/IAcChart";
import {
    useCreateAcChartMutation,
    useGetAcChartListQuery,
    useGetAcNatureListQuery,
    useUpdateAcChartMutation,
} from "../../../state/features/account/accountSlice";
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

/** Form shape. Parent stays undefined for a top-level account. */
interface ChartFormValues {
    name: string;
    code: string;
    description: string;
    natureId: number;
    parentId?: number;
}

/** One account in tree order, with how deep it sits and the accounts above it. */
interface TreeNode {
    chart: IAcChart;
    depth: number;
    ancestors: number[];
    children: number;
}

/** `parentNo` is the id the server round-trips; a top-level account has none. */
const parentIdOf = (chart: IAcChart) => chart.parent?.id ?? chart.parentNo ?? undefined;

const byCode = (a: IAcChart, b: IAcChart) =>
    String(a.code).localeCompare(String(b.code), undefined, { numeric: true });

/** Accounts in parent-then-children order, each level sorted by code. */
const buildTree = (charts: IAcChart[]): TreeNode[] => {
    const ids = new Set(charts.map(chart => chart.id));
    const kids = new Map<number | "root", IAcChart[]>();
    charts.forEach(chart => {
        const parent = parentIdOf(chart);
        // A missing or self-referencing parent leaves the account at the top rather than hidden.
        const key = parent !== undefined && parent !== chart.id && ids.has(parent) ? parent : "root";
        kids.set(key, [...(kids.get(key) ?? []), chart]);
    });
    kids.forEach(list => list.sort(byCode));

    const out: TreeNode[] = [];
    const seen = new Set<number>();
    const walk = (key: number | "root", depth: number, ancestors: number[]) => {
        (kids.get(key) ?? []).forEach(chart => {
            if (seen.has(chart.id)) return;
            seen.add(chart.id);
            out.push({ chart, depth, ancestors, children: kids.get(chart.id)?.length ?? 0 });
            walk(chart.id, depth + 1, [...ancestors, chart.id]);
        });
    };
    walk("root", 0, []);
    // Anything caught in a parent loop never hangs off the top; list it there anyway.
    charts
        .filter(chart => !seen.has(chart.id))
        .sort(byCode)
        .forEach(chart => out.push({ chart, depth: 0, ancestors: [], children: 0 }));
    return out;
};

/** Every account, as a tree under its parents, with editing for admins. */
function AcChart() {
    const { data, isLoading, isError, refetch } = useGetAcChartListQuery();
    const { data: natureData } = useGetAcNatureListQuery();
    const [createAcChart, { isLoading: isCreating }] = useCreateAcChartMutation();
    const [updateAcChart, { isLoading: isUpdating }] = useUpdateAcChartMutation();

    const [filter, setFilter] = useState<Filter>("ALL");
    const [search, setSearch] = useState("");
    const [modalOpen, setModalOpen] = useState(false);
    /** The row being edited, or null when the modal is adding a new account. */
    const [editing, setEditing] = useState<IAcChart | null>(null);
    const [form] = Form.useForm<ChartFormValues>();
    const [messageApi, messageContext] = message.useMessage();

    const charts = useMemo(() => data?.content ?? [], [data]);
    const tree = useMemo(() => buildTree(charts), [charts]);

    const typeOf = (chart: IAcChart) => natureKey(chart.nature?.type);
    const countOf = (type: NatureType) => charts.filter(chart => typeOf(chart) === type).length;
    const chipOptions: ChipOption<Filter>[] = [
        { key: "ALL", label: "All", count: charts.length },
        ...NATURE_ORDER.filter(type => countOf(type) > 0).map(type => ({
            key: type,
            label: NATURE_META[type].plural,
            count: countOf(type),
            nature: type,
        })),
    ];

    // A filter keeps each match's parents in view, dimmed, so the match still reads in context.
    const isFiltered = filter !== "ALL" || search.trim() !== "";
    const matches = (chart: IAcChart) =>
        (filter === "ALL" || typeOf(chart) === filter) &&
        matchesQuery(search, chart.name, chart.code, chart.description, chart.nature?.name);
    const rows = useMemo(() => {
        if (!isFiltered) return tree.map(node => ({ node, dim: false }));
        const keep = new Set<number>();
        tree.forEach(node => {
            if (!matches(node.chart)) return;
            keep.add(node.chart.id);
            node.ancestors.forEach(id => keep.add(id));
        });
        return tree.filter(node => keep.has(node.chart.id)).map(node => ({ node, dim: !matches(node.chart) }));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tree, filter, search]);
    const matchCount = rows.filter(row => !row.dim).length;

    const topLevel = tree.filter(node => node.depth === 0).length;
    const inactive = charts.filter(chart => !chart.active).length;

    // ─── Form ──────────────────────────────────────────────────────────────
    /** Adds a top-level account, or one under `parent` with its nature to start from. */
    const openCreate = (parent?: IAcChart) => {
        setEditing(null);
        form.resetFields();
        if (parent) {
            form.setFieldsValue({ parentId: parent.id, natureId: parent.nature?.id ?? parent.natureNo });
        }
        setModalOpen(true);
    };

    const openEdit = (record: IAcChart) => {
        setEditing(record);
        form.setFieldsValue({
            name: record.name,
            code: String(record.code),
            description: record.description,
            natureId: record.nature?.id ?? record.natureNo,
            parentId: parentIdOf(record),
        });
        setModalOpen(true);
    };

    const closeModal = () => {
        setModalOpen(false);
        setEditing(null);
        form.resetFields();
    };

    const handleSubmit = async () => {
        let values: ChartFormValues;
        try {
            values = await form.validateFields();
        } catch {
            return; // Field-level errors are already shown against the inputs.
        }

        const body = {
            name: values.name.trim(),
            code: values.code.trim(),
            description: values.description?.trim(),
            natureId: values.natureId,
            // Send null rather than omitting, so clearing a parent actually detaches the account.
            parentId: values.parentId ?? null,
        };

        try {
            if (editing) {
                await updateAcChart({ id: editing.id, data: body }).unwrap();
                messageApi.success(`Updated ${body.name}`);
            } else {
                await createAcChart(body).unwrap();
                messageApi.success(`Created ${body.name}`);
            }
            closeModal();
        } catch {
            // The API layer has already shown why; the modal stays open with the input intact.
        }
    };

    // An account can't sit under itself or anything below it.
    const blocked = useMemo(() => {
        if (!editing) return new Set<number>();
        const ids = new Set<number>([editing.id]);
        tree.forEach(node => {
            if (node.ancestors.includes(editing.id)) ids.add(node.chart.id);
        });
        return ids;
    }, [editing, tree]);
    const parentOptions = tree
        .filter(node => !blocked.has(node.chart.id))
        .map(node => ({
            value: node.chart.id,
            label: `${"  ".repeat(node.depth)}${node.chart.code} — ${node.chart.name}`,
            search: `${node.chart.code} ${node.chart.name}`,
        }));

    const natureOptions = (natureData?.content ?? []).map(nature => {
        const key = natureKey(nature.type);
        return { value: nature.id, label: `${nature.name} (${key ? NATURE_META[key].label : nature.type})` };
    });

    /** Name, code and description are each unique in the database; say so before the save fails. */
    const takenBy = (field: (chart: IAcChart) => unknown, value?: string) => {
        const wanted = (value ?? "").trim().toLowerCase();
        return (
            !!wanted &&
            charts.some(chart => chart.id !== editing?.id && String(field(chart) ?? "").trim().toLowerCase() === wanted)
        );
    };
    const unique = (field: (chart: IAcChart) => unknown, what: string) => ({
        validator: (_: unknown, value?: string) =>
            takenBy(field, value) ? Promise.reject(new Error(`Another account already has this ${what}.`)) : Promise.resolve(),
    });

    // ─── Rows ──────────────────────────────────────────────────────────────
    const row = ({ node, dim }: { node: TreeNode; dim: boolean }) => {
        const { chart, depth, children } = node;
        return (
            <li key={chart.id} className={`acp-tr acp-tr--hover acc-row${dim ? " acp-tr--dim" : ""}`}>
                <span className="acc-account" style={{ "--depth": depth } as CSSProperties}>
                    {depth > 0 && <span className="acc-branch" aria-hidden />}
                    <span className="acp-stack">
                        <span className="acc-title">
                            <span className="acp-code">{chart.code}</span>
                            <span className="acp-name" title={chart.name}>
                                {chart.name}
                            </span>
                            {!chart.active && <span className="acp-tag acp-tag--off">Inactive</span>}
                            {children > 0 && (
                                <span className="acc-kids">
                                    {children} {children === 1 ? "sub-account" : "sub-accounts"}
                                </span>
                            )}
                        </span>
                        {chart.description && (
                            <span className="acp-desc" title={chart.description}>
                                {chart.description}
                            </span>
                        )}
                    </span>
                </span>
                <span className="acp-desc acc-nature" title={chart.nature?.name}>
                    {chart.nature?.name ?? "—"}
                </span>
                <span className="acc-type">
                    <TypePill type={chart.nature?.type} />
                </span>
                <span className="acp-actions">
                    <Tooltip title={`Add an account under ${chart.name}`}>
                        <button
                            type="button"
                            className="acp-icon-btn"
                            aria-label={`Add an account under ${chart.name}`}
                            onClick={() => openCreate(chart)}
                        >
                            <PlusOutlined />
                        </button>
                    </Tooltip>
                    <Tooltip title="Edit account">
                        <button
                            type="button"
                            className="acp-icon-btn"
                            aria-label={`Edit ${chart.name}`}
                            onClick={() => openEdit(chart)}
                        >
                            <EditOutlined />
                        </button>
                    </Tooltip>
                </span>
            </li>
        );
    };

    let body: ReactNode;
    if (isLoading) {
        body = <SkeletonRows rows={8} />;
    } else if (isError) {
        body = <ErrorState what="the chart of accounts" onRetry={refetch} />;
    } else if (charts.length === 0) {
        body = (
            <EmptyState
                action={
                    <button type="button" className="acp-btn" onClick={() => openCreate()}>
                        Add the first account
                    </button>
                }
            >
                No accounts yet.
            </EmptyState>
        );
    } else if (rows.length === 0) {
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
            <>
                <div className="acp-tr acp-thead acc-row">
                    <span>Account</span>
                    <span className="acc-nature">Nature</span>
                    <span className="acc-type">Type</span>
                    <span />
                </div>
                <ul className="acc-list">{rows.map(row)}</ul>
            </>
        );
    }

    return (
        <div className="acp-page">
            {messageContext}
            <AcHead
                icon={<ClusterOutlined />}
                title="Chart of accounts"
                sub="Every account postings go to, under its parent"
                stats={
                    isLoading || isError
                        ? undefined
                        : [
                              { label: "Accounts", value: charts.length },
                              { label: "Top level", value: topLevel },
                              ...(inactive > 0 ? [{ label: "Inactive", value: inactive, tone: "bad" as const }] : []),
                          ]
                }
                actions={
                    <Button type="primary" icon={<PlusOutlined />} onClick={() => openCreate()}>
                        Add account
                    </Button>
                }
            />
            <section className="acp-panel club-rise">
                {!isLoading && !isError && charts.length > 0 && (
                    <div className="acp-toolbar">
                        <FilterChips label="Filter by type" options={chipOptions} value={filter} onChange={setFilter} />
                        <div className="acp-toolbar__end">
                            {isFiltered && (
                                <span className="acp-toolbar__count">
                                    {matchCount} of {charts.length}
                                </span>
                            )}
                            <SearchBox value={search} onChange={setSearch} placeholder="Search account, code or nature…" />
                        </div>
                    </div>
                )}
                {body}
            </section>

            <Modal
                title={editing ? `Edit ${editing.name}` : "Add account"}
                open={modalOpen}
                onOk={handleSubmit}
                onCancel={closeModal}
                okText={editing ? "Save changes" : "Add account"}
                confirmLoading={isCreating || isUpdating}
                forceRender
            >
                <Form form={form} layout="vertical" requiredMark="optional" autoComplete="off">
                    <Form.Item label="Name" name="name" rules={[
                            { required: true, whitespace: true, message: "Give the account a name." },
                            unique(chart => chart.name, "name"),
                        ]}>
                        <Input placeholder="e.g. Cash on Hand (Kasem)" />
                    </Form.Item>

                    <Form.Item
                        label="Code"
                        name="code"
                        rules={[
                            { required: true, whitespace: true, message: "Give the account a code." },
                            unique(chart => chart.code, "code"),
                        ]}
                        extra="Follow the pattern of its parent, e.g. 1100-001-003 for another cash account."
                    >
                        <Input placeholder="e.g. 1100-001-003" />
                    </Form.Item>

                    <Form.Item label="Nature" name="natureId" rules={[{ required: true, message: "Pick a nature." }]}>
                        <Select placeholder="Select a nature" options={natureOptions} showSearch optionFilterProp="label" />
                    </Form.Item>

                    <Form.Item
                        label="Parent account"
                        name="parentId"
                        extra="Leave empty for a top-level account. A cash account usually sits under Current Assets."
                    >
                        <Select
                            placeholder="Top level"
                            options={parentOptions}
                            allowClear
                            showSearch
                            optionFilterProp="search"
                        />
                    </Form.Item>

                    {/* Required and unique in the database, though the API does not say so: a blank
                        or repeated description fails the insert rather than being rejected politely. */}
                    <Form.Item
                        label="Description"
                        name="description"
                        rules={[
                            { required: true, whitespace: true, message: "Describe what the account holds." },
                            unique(chart => chart.description, "description"),
                        ]}
                        extra="Must be unique: no two accounts can share a description."
                    >
                        <Input.TextArea rows={2} placeholder="e.g. Cash physically available with Kasem for daily operations." />
                    </Form.Item>
                </Form>
            </Modal>
        </div>
    );
}

export default AcChart;
