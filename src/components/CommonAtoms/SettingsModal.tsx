import React, { useState } from "react";
import { Avatar, Button, Form, Input, Modal, Select, message } from "antd";
import type { MessageInstance } from "antd/es/message/interface";
import { IdcardOutlined, LockOutlined, RobotOutlined } from "@ant-design/icons";
import { useDispatch, useSelector } from "react-redux";
import {
    useChangePasswordMutation,
    useUpdatePlayerDataMutation,
} from "../../state/features/auth/authSlice";
import { useGetPlayerPositionsQuery } from "../../state/features/player/playerSlice";
import { selectLoginInfo, setEmail, setUsername } from "../../state/slices/loginInfoSlice";
import { initialsOf } from "../Tournaments/squadUtils";
import AiTokensPanel from "./AiTokensPanel";
import "./SettingsModal.css";

export type SettingsTab = "details" | "password" | "ai";

interface SettingsModalProps {
    visible: boolean;
    /** The tab it opens on; My details unless said. */
    initialTab?: SettingsTab;
    onClose: () => void;
    playerData: {
        id: number;
        name: string;
        email: string;
        employeeId: string;
        fullName: string;
        skypeId: string;
        mobileNo: string;
        playingPosition?: string;
    };
}


interface DetailsValues {
    name: string;
    email: string;
    employeeId: string;
    mobileNo: string;
    skypeId: string;
    playingPosition?: string;
}

interface PasswordValues {
    oldPassword: string;
    newPassword: string;
    confirmPassword: string;
}

const trimmed = (value?: string | null) => (value ?? "").trim();

interface SettingsBodyProps {
    playerData: SettingsModalProps["playerData"];
    initialTab: SettingsTab;
    onClose: () => void;
    messageApi: MessageInstance;
}

/**
 * The tabs, forms and buttons. Mounted only while the dialog is open, so each opening starts from
 * what the server has rather than from whatever was typed and abandoned last time.
 */
const SettingsBody: React.FC<SettingsBodyProps> = ({ playerData, initialTab, onClose, messageApi }) => {
    const dispatch = useDispatch();
    const loginInfo = useSelector(selectLoginInfo);
    const [detailsForm] = Form.useForm<DetailsValues>();
    const [passwordForm] = Form.useForm<PasswordValues>();
    const [tab, setTab] = useState<SettingsTab>(initialTab);
    const [detailsChanged, setDetailsChanged] = useState(false);

    const [changePassword, { isLoading: isSavingPassword }] = useChangePasswordMutation();
    const [updatePlayerData, { isLoading: isSavingDetails }] = useUpdatePlayerDataMutation();
    const { data: positionsData } = useGetPlayerPositionsQuery();

    const initialDetails: DetailsValues = {
        name: playerData.name ?? "",
        email: playerData.email ?? "",
        employeeId: playerData.employeeId ?? "",
        mobileNo: playerData.mobileNo ?? "",
        skypeId: playerData.skypeId ?? "",
        // Unassigned is the server's "none"; the picker shows its placeholder instead.
        playingPosition:
            playerData.playingPosition && playerData.playingPosition !== "UNASSIGNED"
                ? playerData.playingPosition
                : undefined,
    };

    const emailValue = Form.useWatch("email", detailsForm);
    const emailChanged = trimmed(emailValue ?? initialDetails.email).toLowerCase() !== trimmed(initialDetails.email).toLowerCase();

    const saveDetails = async (values: DetailsValues) => {
        const data = {
            name: trimmed(values.name),
            email: trimmed(values.email),
            employeeId: trimmed(values.employeeId),
            mobileNo: trimmed(values.mobileNo),
            skypeId: trimmed(values.skypeId),
            playingPosition: values.playingPosition,
        };
        try {
            await updatePlayerData({ id: playerData.id, data }).unwrap();
            // The top bar and the sidebar card read these, so they show the change straight away.
            if (data.name !== loginInfo.username) dispatch(setUsername(data.name));
            if (data.email !== loginInfo.email) dispatch(setEmail(data.email));
            messageApi.success("Your details are saved.");
            onClose();
        } catch {
            // The API layer already shows the server's message; leave the form as it is.
        }
    };

    const savePassword = async (values: PasswordValues) => {
        try {
            await changePassword({ oldPassword: values.oldPassword, newPassword: values.newPassword }).unwrap();
            messageApi.success("Password changed. Use the new one next time you sign in.");
            onClose();
        } catch {
            // The API layer already shows why, e.g. a wrong current password.
        }
    };

    const positionOptions = (positionsData?.content ?? [])
        .filter(position => position.name !== "UNASSIGNED")
        .map(position => ({ value: position.name, label: position.description }));

    const details = (
        <Form<DetailsValues>
            form={detailsForm}
            layout="vertical"
            requiredMark={false}
            initialValues={initialDetails}
            onFinish={saveDetails}
            onValuesChange={() => setDetailsChanged(true)}
            className="stg-form"
            name="stg-details"
        >
            <div className="stg-grid">
                <Form.Item label="Name" name="name" rules={[{ required: true, whitespace: true, message: "Your name is needed." }]}>
                    <Input autoComplete="name" />
                </Form.Item>
                <Form.Item
                    label="Email"
                    name="email"
                    rules={[
                        { required: true, message: "Your email is needed." },
                        { type: "email", message: "That doesn't look like an email address." },
                    ]}
                    extra={emailChanged ? "You'll sign in with this email from now on." : undefined}
                >
                    <Input type="email" autoComplete="email" />
                </Form.Item>
                <Form.Item
                    label="Employee ID"
                    name="employeeId"
                    rules={[{ required: true, whitespace: true, message: "Your employee ID is needed." }]}
                >
                    <Input />
                </Form.Item>
                <Form.Item label="Mobile" name="mobileNo">
                    <Input type="tel" inputMode="tel" autoComplete="tel" placeholder="01XXX-XXXXXX" />
                </Form.Item>
                <Form.Item
                    label="MS Teams ID"
                    name="skypeId"
                    rules={[{ required: true, whitespace: true, message: "Your MS Teams ID is needed." }]}
                >
                    <Input />
                </Form.Item>
                <Form.Item
                    label="Playing position"
                    name="playingPosition"
                    rules={[{ required: true, message: "Pick the position you usually play." }]}
                >
                    <Select options={positionOptions} placeholder="Pick a position" showSearch optionFilterProp="label" />
                </Form.Item>
            </div>
        </Form>
    );

    const password = (
        <Form<PasswordValues>
            form={passwordForm}
            layout="vertical"
            requiredMark={false}
            onFinish={savePassword}
            className="stg-form stg-form--narrow"
            name="stg-password"
        >
            <Form.Item
                label="Current password"
                name="oldPassword"
                rules={[{ required: true, message: "Enter the password you use now." }]}
            >
                <Input.Password autoComplete="current-password" />
            </Form.Item>
            <Form.Item
                label="New password"
                name="newPassword"
                dependencies={["oldPassword"]}
                extra="At least 6 characters."
                rules={[
                    { required: true, message: "Choose a new password." },
                    { min: 6, message: "Use at least 6 characters." },
                    ({ getFieldValue }) => ({
                        validator(_, value) {
                            return value && value === getFieldValue("oldPassword")
                                ? Promise.reject(new Error("That's your current password. Choose a different one."))
                                : Promise.resolve();
                        },
                    }),
                ]}
            >
                <Input.Password autoComplete="new-password" />
            </Form.Item>
            <Form.Item
                label="Confirm new password"
                name="confirmPassword"
                dependencies={["newPassword"]}
                rules={[
                    { required: true, message: "Type the new password again." },
                    ({ getFieldValue }) => ({
                        validator(_, value) {
                            return !value || value === getFieldValue("newPassword")
                                ? Promise.resolve()
                                : Promise.reject(new Error("The two passwords don't match."));
                        },
                    }),
                ]}
            >
                <Input.Password autoComplete="new-password" />
            </Form.Item>
        </Form>
    );

    const footer =
        tab === "details" ? (
            <div className="stg-foot">
                <span className="stg-foot__note">
                    {detailsChanged ? "Shown on the player list and your profile." : "No changes yet."}
                </span>
                <Button onClick={onClose}>Cancel</Button>
                <Button type="primary" htmlType="submit" form="stg-details" loading={isSavingDetails} disabled={!detailsChanged}>
                    Save details
                </Button>
            </div>
        ) : tab === "ai" ? (
            <div className="stg-foot">
                <span className="stg-foot__note">Treat a token like a password: never share it.</span>
                <Button onClick={onClose}>Close</Button>
            </div>
        ) : (
            <div className="stg-foot">
                <span className="stg-foot__note">You stay signed in on this device.</span>
                <Button onClick={onClose}>Cancel</Button>
                <Button type="primary" htmlType="submit" form="stg-password" loading={isSavingPassword}>
                    Change password
                </Button>
            </div>
        );

    return (
        <>
            <div className="stg-tabs" role="tablist" aria-label="Settings">
                <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "details"}
                    className={`stg-tab${tab === "details" ? " is-on" : ""}`}
                    onClick={() => setTab("details")}
                >
                    <IdcardOutlined /> My details
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "password"}
                    className={`stg-tab${tab === "password" ? " is-on" : ""}`}
                    onClick={() => setTab("password")}
                >
                    <LockOutlined /> Password
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={tab === "ai"}
                    className={`stg-tab${tab === "ai" ? " is-on" : ""}`}
                    onClick={() => setTab("ai")}
                >
                    <RobotOutlined /> AI assistants
                </button>
            </div>
            {/* The forms stay mounted, so switching tabs keeps what was typed. */}
            <div hidden={tab !== "details"}>{details}</div>
            <div hidden={tab !== "password"}>{password}</div>
            {tab === "ai" && <AiTokensPanel messageApi={messageApi} />}
            {footer}
        </>
    );
};

/** Your own details, password and AI assistant tokens. Each tab saves on its own. */
const SettingsModal: React.FC<SettingsModalProps> = ({ visible, initialTab = "details", onClose, playerData }) => {
    const loginInfo = useSelector(selectLoginInfo);
    // Out here, so a success message outlives the dialog that closes on it.
    const [messageApi, messageContext] = message.useMessage();

    return (
        <>
            {messageContext}
            <Modal
                open={visible}
                onCancel={onClose}
                width={560}
                maskClosable={false}
                destroyOnHidden
                className="stg"
                footer={null}
                title={
                    <div className="stg-head">
                        <Avatar className="stg-head__avatar" src={loginInfo.image || undefined} alt="" size={40}>
                            {initialsOf(playerData.name)}
                        </Avatar>
                        <div className="stg-head__who">
                            <div className="stg-head__title">Settings</div>
                            <div className="stg-head__sub">
                                {playerData.name} · {playerData.email}
                            </div>
                        </div>
                    </div>
                }
            >
                <SettingsBody playerData={playerData} initialTab={initialTab} onClose={onClose} messageApi={messageApi} />
            </Modal>
        </>
    );
};

export default SettingsModal;
