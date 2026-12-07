import { CopyOutlined, EditOutlined, PlusOutlined, ReadOutlined } from "@ant-design/icons";
import { Button, Form, Input, Modal, Skeleton, Tooltip, message } from "antd";
import React, { useMemo, useState } from "react";
import { useSelector } from "react-redux";
import {
    IClubRules,
    useCreateClubRulesMutation,
    useGetClubRulesQuery,
    useUpdateClubRulesMutation,
} from "../../state/features/clubRules/clubRulesSlice";
import { selectLoginInfo } from "../../state/slices/loginInfoSlice";
import { canManageClubRules } from "../../utils/roleUtils";
import "./ClubRules.css";

/** "01", "02" … so the numbers line up down the list. */
const ruleNumber = (index: number) => String(index + 1).padStart(2, "0");

/** The rules are mostly written in Bangla. Marking them lets the browser pick a Bengali font and break lines properly. */
const isBangla = (text: string) => /[ঀ-৿]/.test(text);

const normalise = (text?: string) => (text ?? "").trim().replace(/\s+/g, " ");

export default function ClubRules() {
    const loginInfo = useSelector(selectLoginInfo);
    const canManage = canManageClubRules(loginInfo.roles);
    const [messageApi, messageContext] = message.useMessage();

    const { data, isLoading, isError, refetch } = useGetClubRulesQuery();
    const [createRule, { isLoading: isCreating }] = useCreateClubRulesMutation();
    const [updateRule, { isLoading: isUpdating }] = useUpdateClubRulesMutation();

    const [form] = Form.useForm<{ description: string }>();
    const [modalOpen, setModalOpen] = useState(false);
    // null while adding a new rule.
    const [editing, setEditing] = useState<IClubRules | null>(null);

    // Oldest first, so a rule keeps its number when others are added after it.
    const rules = useMemo(() => [...(data?.content ?? [])].sort((a, b) => (a.id ?? 0) - (b.id ?? 0)), [data]);

    const editingIndex = editing ? rules.findIndex(rule => rule.id === editing.id) : -1;
    const modalTitle = editing ? `Edit rule ${ruleNumber(editingIndex)}` : `Add rule ${ruleNumber(rules.length)}`;

    const openModal = (rule: IClubRules | null) => {
        setEditing(rule);
        form.resetFields();
        form.setFieldsValue({ description: rule?.description ?? "" });
        setModalOpen(true);
    };

    const closeModal = () => {
        setModalOpen(false);
        setEditing(null);
    };

    const save = async () => {
        let values: { description: string };
        try {
            values = await form.validateFields();
        } catch {
            return;
        }
        const description = values.description.trim();
        try {
            if (editing) {
                await updateRule({ id: editing.id, description }).unwrap();
                messageApi.success(`Rule ${ruleNumber(editingIndex)} updated.`);
            } else {
                await createRule({ description }).unwrap();
                messageApi.success(`Rule ${ruleNumber(rules.length)} added.`);
            }
            closeModal();
        } catch {
            // The API layer already shows the server's message; keep the form open to fix it.
        }
    };

    // As a numbered list, ready to paste into the team chat.
    const copyAll = async () => {
        const text = ["BRFC Club Rules", "", ...rules.map((rule, i) => `${i + 1}. ${normalise(rule.description)}`)].join(
            "\n"
        );
        try {
            await navigator.clipboard.writeText(text);
            messageApi.success(`All ${rules.length} rules copied.`);
        } catch {
            messageApi.error("Couldn't copy the rules. Select the text and copy it instead.");
        }
    };

    // ─── Body ─────────────────────────────────────────────────────────────────
    let body: React.ReactNode;
    if (isLoading) {
        body = (
            <ol className="cr-list">
                {Array.from({ length: 6 }).map((_, i) => (
                    <li key={i} className="cr-rule">
                        <span className="cr-rule__num">{ruleNumber(i)}</span>
                        <Skeleton active title={false} paragraph={{ rows: 2 }} className="cr-rule__skeleton" />
                    </li>
                ))}
            </ol>
        );
    } else if (isError) {
        body = (
            <div className="cr-empty">
                <span>Couldn't load the club rules.</span>
                <button type="button" className="cr-btn" onClick={() => refetch()}>
                    Try again
                </button>
            </div>
        );
    } else if (rules.length === 0) {
        body = (
            <div className="cr-empty">
                <span>
                    {canManage ? "No rules yet. Add the first one members should follow." : "No club rules have been added yet."}
                </span>
                {canManage && (
                    <button type="button" className="cr-btn" onClick={() => openModal(null)}>
                        <PlusOutlined /> Add the first rule
                    </button>
                )}
            </div>
        );
    } else {
        body = (
            <ol className="cr-list">
                {rules.map((rule, i) => (
                    <li key={rule.id ?? i} id={`rule-${i + 1}`} className="cr-rule">
                        <span className="cr-rule__num" aria-hidden>
                            {ruleNumber(i)}
                        </span>
                        <p className="cr-rule__text" lang={isBangla(rule.description) ? "bn" : undefined}>
                            {rule.description}
                        </p>
                        {canManage && (
                            <Tooltip title={`Edit rule ${ruleNumber(i)}`}>
                                <button
                                    type="button"
                                    className="cr-rule__edit"
                                    aria-label={`Edit rule ${i + 1}`}
                                    onClick={() => openModal(rule)}
                                >
                                    <EditOutlined />
                                </button>
                            </Tooltip>
                        )}
                    </li>
                ))}
            </ol>
        );
    }

    return (
        <div className="cr-page">
            {messageContext}
            <section className={`cr-panel club-rise${rules.length > 1 ? " cr-panel--split" : ""}`}>
                <header className="cr-head">
                    <span className="cr-head__badge" aria-hidden>
                        <ReadOutlined />
                    </span>
                    <div className="cr-head__text">
                        <h1 className="cr-head__title">Club Rules</h1>
                        <div className="cr-head__sub">
                            {isLoading
                                ? "Loading…"
                                : rules.length === 0
                                  ? "What every member plays by, on and off the pitch"
                                  : `${rules.length} rule${rules.length === 1 ? "" : "s"} every member plays by, on and off the pitch`}
                        </div>
                    </div>
                    <div className="cr-head__actions">
                        {rules.length > 0 && (
                            <Tooltip title="Copy every rule as a numbered list, ready to paste into the team chat">
                                <button type="button" className="cr-btn cr-btn--quiet" onClick={copyAll}>
                                    <CopyOutlined /> <span className="cr-btn__label">Copy all</span>
                                </button>
                            </Tooltip>
                        )}
                        {canManage && (
                            <Button type="primary" icon={<PlusOutlined />} onClick={() => openModal(null)}>
                                Add rule
                            </Button>
                        )}
                    </div>
                </header>
                {body}
            </section>

            <Modal
                title={modalTitle}
                open={modalOpen}
                onOk={save}
                onCancel={closeModal}
                okText={editing ? "Save changes" : "Add rule"}
                confirmLoading={isCreating || isUpdating}
                // Keeps the form mounted, so it can be filled in before the modal opens.
                forceRender
                className="cr-modal"
            >
                <Form form={form} layout="vertical" autoComplete="off">
                    <Form.Item
                        name="description"
                        label="Rule"
                        extra="Write it the way members should read it. Bangla or English both work."
                        rules={[
                            { required: true, whitespace: true, message: "Write the rule first." },
                            {
                                validator: (_, value?: string) => {
                                    const text = normalise(value);
                                    const twin = rules.findIndex(
                                        rule => rule.id !== editing?.id && normalise(rule.description) === text
                                    );
                                    return text && twin >= 0
                                        ? Promise.reject(new Error(`This is already rule ${ruleNumber(twin)}.`))
                                        : Promise.resolve();
                                },
                            },
                        ]}
                    >
                        <Input.TextArea
                            className="cr-modal__text"
                            placeholder="e.g. Monthly fees are due by the 5th of each month."
                            autoSize={{ minRows: 4, maxRows: 10 }}
                            showCount
                        />
                    </Form.Item>
                </Form>
            </Modal>
        </div>
    );
}
