import React, { useState } from "react";
import { Alert, Button, Checkbox, Form, Input, Popconfirm, Select, Skeleton } from "antd";
import type { MessageInstance } from "antd/es/message/interface";
import { CopyOutlined } from "@ant-design/icons";
import { useSelector } from "react-redux";
import { selectLoginInfo } from "../../state/slices/loginInfoSlice";
import {
    McpToken,
    useCreateMcpTokenMutation,
    useGetMyMcpTokensQuery,
    useRevokeMcpTokenMutation,
} from "../../state/features/mcpTokens/mcpTokenSlice";
import { API_URL } from "../../settings";
import { canManageTeams } from "../../utils/roleUtils";
import { getMatchDateParts } from "../../utils/matchTime";

const LIFETIMES = [
    { value: 30, label: "30 days" },
    { value: 90, label: "90 days" },
    { value: 365, label: "1 year" },
];

interface NewToken {
    name: string;
    validDays: number;
    canWrite?: boolean;
}

const day = (raw?: string) => {
    const p = getMatchDateParts(raw);
    return p ? `${p.day} ${p.month} ${p.year}` : "";
};

export const claudeCommand = (token: string) =>
    `claude mcp add --transport http brfc ${API_URL}/mcp --header "Authorization: Bearer ${token}"`;

/** The AI assistants tab: tokens that let Claude and others use the club's MCP server as you. */
const AiTokensPanel: React.FC<{ messageApi: MessageInstance }> = ({ messageApi }) => {
    const { roles } = useSelector(selectLoginInfo);
    const [form] = Form.useForm<NewToken>();
    const [made, setMade] = useState<McpToken | null>(null);
    const { data, isLoading, isError } = useGetMyMcpTokensQuery();
    const [createToken, { isLoading: isCreating }] = useCreateMcpTokenMutation();
    const [revokeToken] = useRevokeMcpTokenMutation();
    const tokens = data?.content ?? [];
    const mayBuildTeams = canManageTeams(roles ?? []);

    const create = async ({ name, validDays, canWrite }: NewToken) => {
        try {
            const res = await createToken({ name: name.trim(), validDays, canWrite: Boolean(canWrite) }).unwrap();
            setMade(res.content);
            form.resetFields();
        } catch {
            // The API layer already shows the server's message.
        }
    };

    const revoke = async (token: McpToken) => {
        try {
            await revokeToken({ id: token.id }).unwrap();
            if (made?.id === token.id) setMade(null);
            messageApi.success(`"${token.name}" no longer works.`);
        } catch {
            // The API layer already shows the server's message.
        }
    };

    const copy = async (text: string, what: string) => {
        try {
            await navigator.clipboard.writeText(text);
            messageApi.success(`${what} copied.`);
        } catch {
            messageApi.warning("Couldn't reach the clipboard. Select the text and copy it.");
        }
    };

    return (
        <div className="stg-ai">
            <p className="stg-ai__intro">
                A token lets an AI assistant such as Claude use the club's data as you
                {mayBuildTeams ? ", and build teams if you allow changes" : ""}. It can't open your account, payments or
                password.
            </p>

            {made?.token && (
                <Alert
                    type="success"
                    className="stg-ai__made"
                    message="Copy your token now. It won't be shown again."
                    description={
                        <>
                            <code className="stg-ai__token">{made.token}</code>
                            <div className="stg-ai__copy">
                                <Button size="small" type="primary" icon={<CopyOutlined />} onClick={() => copy(made.token!, "Token")}>
                                    Copy token
                                </Button>
                                <Button size="small" icon={<CopyOutlined />} onClick={() => copy(claudeCommand(made.token!), "Command")}>
                                    Copy Claude Code command
                                </Button>
                            </div>
                        </>
                    }
                />
            )}

            <Form<NewToken>
                form={form}
                layout="vertical"
                requiredMark={false}
                initialValues={{ validDays: 90, canWrite: false }}
                onFinish={create}
                className="stg-form"
                name="stg-ai"
            >
                <div className="stg-ai__new">
                    <Form.Item label="Name" name="name" rules={[{ required: true, whitespace: true, message: "Name it, so you know it later." }]}>
                        <Input maxLength={60} placeholder="Claude on my laptop" autoComplete="off" />
                    </Form.Item>
                    <Form.Item label="Lasts" name="validDays">
                        <Select options={LIFETIMES} />
                    </Form.Item>
                    <Button type="primary" htmlType="submit" loading={isCreating}>
                        Create token
                    </Button>
                </div>
                {mayBuildTeams && (
                    <Form.Item name="canWrite" valuePropName="checked">
                        <Checkbox>Allow changes: it can save teams, captains and goalkeepers</Checkbox>
                    </Form.Item>
                )}
            </Form>

            {isLoading ? (
                <Skeleton active title={false} paragraph={{ rows: 2 }} />
            ) : isError ? (
                <p className="stg-ai__none">Couldn't load your tokens. Close Settings and try again.</p>
            ) : tokens.length === 0 ? (
                <p className="stg-ai__none">You have no tokens yet.</p>
            ) : (
                <ul className="stg-ai__list" aria-label="Your tokens">
                    {tokens.map((token) => (
                        <li key={token.id} className="stg-ai__row">
                            <div className="stg-ai__what">
                                <div className="stg-ai__name" title={token.name}>
                                    {token.name}
                                </div>
                                <div className="stg-ai__meta">
                                    …{token.tokenEnding} · {token.canWrite ? "Can make changes" : "Read only"} · Ends {day(token.expiresAt)} ·{" "}
                                    {token.lastUsedAt ? `Used ${day(token.lastUsedAt)}` : "Not used yet"}
                                </div>
                            </div>
                            <Popconfirm
                                title="Revoke this token?"
                                description="The assistant using it stops working at once."
                                okText="Revoke"
                                okButtonProps={{ danger: true }}
                                onConfirm={() => revoke(token)}
                            >
                                <Button size="small" danger aria-label={`Revoke ${token.name}`}>
                                    Revoke
                                </Button>
                            </Popconfirm>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
};

export default AiTokensPanel;
