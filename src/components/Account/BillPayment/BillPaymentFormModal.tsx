import { useEffect, useMemo, useState } from "react";
import { Alert, Button, DatePicker, Divider, Form, Input, InputNumber, Modal, Select, message } from "antd";
import { PlusOutlined } from "@ant-design/icons";
import dayjs, { Dayjs } from "dayjs";
import IAcBillPayment from "../../../interfaces/IAcBillPayment";
import ICostType from "../../../interfaces/ICostType";
import {
    AcBillPaymentRequest,
    useCreateAcBillPaymentMutation,
    useGetCostTypeListQuery,
    useUpdateAcBillPaymentMutation,
} from "../../../state/features/account/accountSlice";
import { fmtMoney } from "../../../utils/acFormat";
import CostTypeFormModal from "../Configuration/CostTypeFormModal";
import { costTypeLabel } from "./costTypeLabel";

interface FormValues {
    costTypeId: number;
    amount: number;
    paymentDate: Dayjs;
    description?: string;
}

/** The server's limit on a payment's comment. */
const DESCRIPTION_MAX = 500;

/**
 * Records a bill payment, or corrects one. The money comes out of the recorder's own cash; a
 * correction keeps the account the payment was made from.
 */
function BillPaymentFormModal({
    open,
    editing,
    cash,
    onClose,
}: {
    open: boolean;
    /** The payment being corrected, or null to record a new one. */
    editing: IAcBillPayment | null;
    /** The recorder's own cash account, which a new payment comes out of. */
    cash?: { accountName: string | null; balance: number } | null;
    onClose: () => void;
}) {
    const [form] = Form.useForm<FormValues>();
    const [messageApi, messageContext] = message.useMessage();
    const { data: costTypeData, isLoading: costTypesLoading } = useGetCostTypeListQuery(undefined, { skip: !open });
    const [createPayment, { isLoading: isCreating }] = useCreateAcBillPaymentMutation();
    const [updatePayment, { isLoading: isUpdating }] = useUpdateAcBillPaymentMutation();
    /** Open when the type this payment needs doesn't exist yet and is being added inline. */
    const [costTypeModalOpen, setCostTypeModalOpen] = useState(false);

    const costTypeId = Form.useWatch("costTypeId", form);
    const amount = Form.useWatch("amount", form);

    // Filled afresh on every open; the form stays mounted between opens (forceRender).
    useEffect(() => {
        if (!open) return;
        form.resetFields();
        if (editing) {
            form.setFieldsValue({
                costTypeId: editing.costType?.id,
                amount: Number(editing.amount),
                paymentDate: dayjs(editing.paymentDate),
                description: editing.description ?? undefined,
            });
        } else {
            form.setFieldsValue({ paymentDate: dayjs() });
        }
    }, [open, editing, form]);

    // Retired types stay on the payments already filed under them but aren't offered for new ones.
    // The one being corrected is kept, so editing it doesn't silently clear the field.
    const costTypes = useMemo<ICostType[]>(
        () =>
            (costTypeData?.content ?? [])
                .filter(type => type.active || type.id === editing?.costType?.id)
                .sort((a, b) => a.name.localeCompare(b.name)),
        [costTypeData, editing]
    );
    const picked = costTypes.find(type => type.id === costTypeId);

    const value = typeof amount === "number" && amount > 0 ? amount : 0;
    // A new payment can't take more than its payer holds; the server refuses it, so say so first.
    const overdraws = !editing && !!cash && value > 0 && value > cash.balance;

    const submit = async () => {
        let values: FormValues;
        try {
            values = await form.validateFields();
        } catch {
            return; // The form shows what's missing.
        }
        const body: AcBillPaymentRequest = {
            costTypeId: values.costTypeId,
            amount: values.amount,
            paymentDate: values.paymentDate.format("YYYY-MM-DD"),
            description: values.description?.trim() || undefined,
            isPaid: true,
        };
        const what = `৳${fmtMoney(values.amount)} for ${costTypeLabel(picked?.name ?? "")}`;
        // Failures are reported by the API layer; this only confirms what worked.
        try {
            if (editing) {
                await updatePayment({ id: editing.id, data: body }).unwrap();
                messageApi.success(`Saved ${editing.code}: ${what}`);
            } else {
                await createPayment(body).unwrap();
                messageApi.success(`Recorded ${what}`);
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
                title={editing ? `Edit bill ${editing.code}` : "Record a bill payment"}
                open={open}
                onCancel={onClose}
                onOk={submit}
                okText={editing ? "Save changes" : value > 0 ? `Pay ৳${fmtMoney(value)}` : "Record"}
                okButtonProps={{ disabled: overdraws }}
                confirmLoading={isCreating || isUpdating}
                width={520}
                forceRender
            >
                <Form form={form} layout="vertical" requiredMark="optional" autoComplete="off" className="acl-form">
                    <Form.Item
                        label="What it was for"
                        name="costTypeId"
                        rules={[{ required: true, message: "Pick a cost type." }]}
                        extra={picked?.chartName ? `Posts to ${picked.chartName}` : undefined}
                    >
                        <Select
                            showSearch
                            placeholder="Pick a cost type"
                            loading={costTypesLoading}
                            optionFilterProp="label"
                            options={costTypes.map(type => ({
                                value: type.id,
                                label: type.active ? costTypeLabel(type.name) : `${costTypeLabel(type.name)} (inactive)`,
                            }))}
                            // The type a payment needs may not exist yet, and leaving the form to add it
                            // would lose what has been typed. onMouseDown is suppressed so the click
                            // doesn't blur the select and close the list before it registers.
                            popupRender={menu => (
                                <>
                                    {menu}
                                    <Divider style={{ margin: "6px 0" }} />
                                    <Button
                                        type="text"
                                        icon={<PlusOutlined />}
                                        block
                                        onMouseDown={event => event.preventDefault()}
                                        onClick={() => setCostTypeModalOpen(true)}
                                    >
                                        Add a new cost type
                                    </Button>
                                </>
                            )}
                        />
                    </Form.Item>

                    <div className="acl-form__row acl-form__row--2">
                        <Form.Item
                            label="Amount"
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
                                formatter={v => (v === undefined || v === null ? "" : `${v}`.replace(/\B(?=(\d{3})+(?!\d))/g, ","))}
                                parser={v => Number((v ?? "").replace(/,/g, ""))}
                            />
                        </Form.Item>
                        <Form.Item label="Paid on" name="paymentDate" rules={[{ required: true, message: "Pick the day it was paid." }]}>
                            <DatePicker
                                format="DD MMM YYYY"
                                allowClear={false}
                                disabledDate={day => day.isAfter(dayjs(), "day")}
                                style={{ width: "100%" }}
                            />
                        </Form.Item>
                    </div>

                    <Form.Item label="Comment" name="description">
                        <Input.TextArea
                            autoSize={{ minRows: 2, maxRows: 4 }}
                            maxLength={DESCRIPTION_MAX}
                            showCount
                            placeholder="e.g. Ground rent for the Friday slot"
                        />
                    </Form.Item>
                </Form>

                {overdraws && cash && (
                    <Alert
                        type="error"
                        showIcon
                        className="acl-form__alert"
                        message={`That's more than the ৳${fmtMoney(cash.balance)} you hold. Take a handover first, or pay less.`}
                    />
                )}

                <div className="acl-form__sum" aria-live="polite">
                    {value > 0 && picked ? (
                        <span>
                            <strong>৳{fmtMoney(value)}</strong> for {costTypeLabel(picked.name)}
                        </span>
                    ) : (
                        <span className="acl-form__into">Pick what it was for and the amount.</span>
                    )}
                    <span className="acl-form__into">
                        {editing
                            ? editing.voucherCode
                                ? `Voucher ${editing.voucherCode} is updated to match.`
                                : "Its voucher is updated to match."
                            : cash
                            ? `From ${cash.accountName || "your cash"}, holding ৳${fmtMoney(cash.balance)}.`
                            : "From your cash."}
                    </span>
                </div>
            </Modal>

            {/* Outside the payment modal, so adding a type never unmounts the half-filled form
                behind it. The Cost Types screen's own form, so the rules match. */}
            <CostTypeFormModal
                open={costTypeModalOpen}
                editing={null}
                onClose={() => setCostTypeModalOpen(false)}
                onSaved={created => {
                    form.setFieldsValue({ costTypeId: created.id });
                    setCostTypeModalOpen(false);
                }}
            />
        </>
    );
}

export default BillPaymentFormModal;
