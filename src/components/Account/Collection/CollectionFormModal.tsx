import { useEffect, useMemo, useRef } from "react";
import { Alert, DatePicker, Form, Input, InputNumber, Modal, Select, message } from "antd";
import dayjs, { Dayjs } from "dayjs";
import IAcCollection from "../../../interfaces/IAcCollection";
import { useGetPlayersQuery } from "../../../state/features/player/playerSlice";
import {
    AcCollectionRequest,
    useCreateAcCollectionMutation,
    useUpdateAcCollectionMutation,
} from "../../../state/features/account/accountSlice";
import { fmtMoney } from "../../../utils/acFormat";

interface FormValues {
    playerIds: number[];
    amount: number;
    monthOfPayment: Dayjs;
    date: Dayjs;
    description?: string;
}

/** What a new collection starts at when there is nothing to go by. */
const DEFAULT_AMOUNT = 1000;

const monthKey = (value: Dayjs | string | Date) => dayjs(value).format("YYYY-MM");

export const playerIdsOf = (collection: IAcCollection): number[] =>
    collection.playerIds?.length ? collection.playerIds : (collection.players ?? []).map(p => p.id);

/**
 * Records a collection, or corrects one. One form for one player or many: each pays the same
 * amount for the same month, and the server writes one receipt voucher for the lot.
 */
function CollectionFormModal({
    open,
    editing,
    collections,
    cashAccountName,
    onClose,
}: {
    open: boolean;
    /** The collection being corrected, or null to record a new one. */
    editing: IAcCollection | null;
    /** Every collection loaded, to warn about paying twice and to suggest the usual amount. */
    collections: IAcCollection[];
    /** The recorder's own cash account, which a new collection is paid into. */
    cashAccountName?: string | null;
    onClose: () => void;
}) {
    const [form] = Form.useForm<FormValues>();
    const [messageApi, messageContext] = message.useMessage();
    const { data: playersData, isLoading: playersLoading } = useGetPlayersQuery(undefined, { skip: !open });
    const [createCollection, { isLoading: isCreating }] = useCreateAcCollectionMutation();
    const [updateCollection, { isLoading: isUpdating }] = useUpdateAcCollectionMutation();

    // The newest collection's rate is almost always the next one's. Read through a ref so a list
    // refetch while the form is open doesn't reset what is being typed.
    const suggestedAmount = useRef(DEFAULT_AMOUNT);
    suggestedAmount.current = collections.length ? Number(collections[0].amount) : DEFAULT_AMOUNT;

    const pickedIds = Form.useWatch("playerIds", form);
    const amount = Form.useWatch("amount", form);
    const month = Form.useWatch("monthOfPayment", form);

    // Filled afresh on every open, from the row being corrected or from today's defaults. The form
    // stays mounted between opens (forceRender), so this is what keeps one edit out of the next.
    useEffect(() => {
        if (!open) return;
        form.resetFields();
        if (editing) {
            form.setFieldsValue({
                playerIds: playerIdsOf(editing),
                amount: Number(editing.amount),
                monthOfPayment: dayjs(editing.monthOfPayment),
                date: dayjs(editing.date),
                description: editing.description ?? undefined,
            });
        } else {
            form.setFieldsValue({
                playerIds: [],
                amount: suggestedAmount.current,
                monthOfPayment: dayjs().startOf("month"),
                date: dayjs(),
            });
        }
    }, [open, editing, form]);

    // Who has already paid for the month picked, leaving out the collection being corrected.
    const paidForMonth = useMemo(() => {
        const paid = new Set<number>();
        if (!month) return paid;
        const key = monthKey(month);
        for (const collection of collections) {
            if (collection.id === editing?.id || monthKey(collection.monthOfPayment) !== key) continue;
            playerIdsOf(collection).forEach(id => paid.add(id));
        }
        return paid;
    }, [collections, editing, month]);

    const editingIds = useMemo(() => new Set(editing ? playerIdsOf(editing) : []), [editing]);

    // Active players by name. An inactive one stays on offer only when this collection already
    // names them, so correcting an old collection doesn't silently drop them.
    const options = useMemo(
        () =>
            (playersData?.content ?? [])
                .filter(player => player.active || editingIds.has(player.id))
                .sort((a, b) => a.name.localeCompare(b.name))
                .map(player => ({
                    value: player.id,
                    label: player.employeeId ? `${player.name} · ${player.employeeId}` : player.name,
                    name: player.name,
                })),
        [playersData, editingIds]
    );

    const picked: number[] = Array.isArray(pickedIds) ? pickedIds : [];
    const doublePaid = picked.filter(id => paidForMonth.has(id));
    const nameOf = (id: number) => options.find(option => option.value === id)?.name ?? `Player ${id}`;
    const unpaidActive = options.filter(option => !paidForMonth.has(option.value) && !picked.includes(option.value));
    const perPlayer = typeof amount === "number" && amount > 0 ? amount : 0;
    const total = perPlayer * picked.length;
    const monthName = month ? dayjs(month).format("MMMM YYYY") : "the month";

    const submit = async () => {
        let values: FormValues;
        try {
            values = await form.validateFields();
        } catch {
            return; // The form shows what's missing.
        }
        const body: AcCollectionRequest = {
            playerIds: values.playerIds,
            amount: values.amount,
            date: values.date.format("YYYY-MM-DD"),
            monthOfPayment: values.monthOfPayment.startOf("month").format("YYYY-MM-DD"),
            description: values.description?.trim() || undefined,
        };
        const summary = `৳${fmtMoney(values.amount * values.playerIds.length)} from ${values.playerIds.length} player${
            values.playerIds.length === 1 ? "" : "s"
        }`;
        // Failures are reported by the API layer; this only confirms what worked.
        try {
            if (editing) {
                await updateCollection({ id: editing.id, data: body }).unwrap();
                messageApi.success(`Saved ${editing.transactionId}: ${summary}`);
            } else {
                await createCollection(body).unwrap();
                messageApi.success(`Recorded ${summary} for ${values.monthOfPayment.format("MMMM")}`);
            }
            onClose();
        } catch {
            // Shown by the API layer.
        }
    };

    return (
        <>
            {messageContext}
            <Modal
                title={editing ? `Edit collection ${editing.transactionId}` : "Record a collection"}
                open={open}
                onCancel={onClose}
                onOk={submit}
                okText={editing ? "Save changes" : total > 0 ? `Record ৳${fmtMoney(total)}` : "Record"}
                confirmLoading={isCreating || isUpdating}
                width={560}
                forceRender
            >
                <Form form={form} layout="vertical" requiredMark="optional" autoComplete="off" className="acl-form">
                    <Form.Item
                        label="Paid by"
                        name="playerIds"
                        rules={[{ required: true, type: "array", min: 1, message: "Pick at least one player." }]}
                        extra={
                            !editing && unpaidActive.length > 0 && month ? (
                                <button
                                    type="button"
                                    className="acl-link"
                                    onClick={() =>
                                        form.setFieldValue("playerIds", [...picked, ...unpaidActive.map(o => o.value)])
                                    }
                                >
                                    Add everyone not yet paid for {dayjs(month).format("MMMM")} ({unpaidActive.length})
                                </button>
                            ) : undefined
                        }
                    >
                        <Select
                            mode="multiple"
                            showSearch
                            allowClear
                            placeholder="Search players"
                            loading={playersLoading}
                            options={options}
                            optionFilterProp="label"
                            maxTagCount="responsive"
                            optionRender={option => (
                                <span className="acl-opt">
                                    <span>{option.label}</span>
                                    {paidForMonth.has(option.value as number) && (
                                        <span className="acl-opt__paid">Paid {dayjs(month).format("MMM")}</span>
                                    )}
                                </span>
                            )}
                        />
                    </Form.Item>

                    <div className="acl-form__row">
                        <Form.Item
                            label="Amount per player"
                            name="amount"
                            rules={[
                                { required: true, message: "Enter the amount." },
                                { type: "number", min: 0.01, message: "Must be more than zero." },
                            ]}
                        >
                            <InputNumber<number>
                                prefix="৳"
                                min={0}
                                step={100}
                                precision={2}
                                style={{ width: "100%" }}
                                formatter={value => (value === undefined || value === null ? "" : `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ","))}
                                parser={value => Number((value ?? "").replace(/,/g, ""))}
                            />
                        </Form.Item>
                        <Form.Item
                            label="For the month of"
                            name="monthOfPayment"
                            rules={[{ required: true, message: "Pick the month being paid for." }]}
                        >
                            <DatePicker picker="month" format="MMMM YYYY" allowClear={false} style={{ width: "100%" }} />
                        </Form.Item>
                        <Form.Item
                            label="Received on"
                            name="date"
                            rules={[{ required: true, message: "Pick the day it was received." }]}
                        >
                            <DatePicker
                                format="DD MMM YYYY"
                                allowClear={false}
                                disabledDate={day => day.isAfter(dayjs(), "day")}
                                style={{ width: "100%" }}
                            />
                        </Form.Item>
                    </div>

                    <Form.Item label="Comment" name="description">
                        <Input.TextArea autoSize={{ minRows: 2, maxRows: 4 }} placeholder="e.g. Paid two months together" />
                    </Form.Item>
                </Form>

                {doublePaid.length > 0 && (
                    <Alert
                        type="warning"
                        showIcon
                        className="acl-form__alert"
                        message={`${doublePaid.map(nameOf).join(", ")} already ${
                            doublePaid.length === 1 ? "has" : "have"
                        } a collection for ${monthName}. Saving records another.`}
                    />
                )}

                <div className="acl-form__sum" aria-live="polite">
                    {picked.length > 0 && perPlayer > 0 ? (
                        <>
                            <span>
                                {picked.length} player{picked.length === 1 ? "" : "s"} × ৳{fmtMoney(perPlayer)} ={" "}
                                <strong>৳{fmtMoney(total)}</strong>
                            </span>
                            <span className="acl-form__into">
                                {editing
                                    ? editing.voucherCode
                                        ? `Voucher ${editing.voucherCode} is updated to match.`
                                        : "Its voucher is updated to match."
                                    : `Into ${cashAccountName || "your cash"}.`}
                            </span>
                        </>
                    ) : (
                        <span className="acl-form__into">Pick the players and the amount to see the total.</span>
                    )}
                </div>
            </Modal>
        </>
    );
}

export default CollectionFormModal;
