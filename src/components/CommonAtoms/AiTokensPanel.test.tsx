import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { McpToken } from "../../state/features/mcpTokens/mcpTokenSlice";
import AiTokensPanel from "./AiTokensPanel";

let mockRoles = ["COORDINATOR"];
let mockTokens: McpToken[] = [];
const mockCreate = jest.fn();
const mockRevoke = jest.fn();
jest.mock("react-redux", () => ({ useSelector: () => ({ roles: mockRoles }) }));
jest.mock("../../state/slices/loginInfoSlice", () => ({ selectLoginInfo: jest.fn() }));
jest.mock("../../state/features/mcpTokens/mcpTokenSlice", () => ({
    useGetMyMcpTokensQuery: () => ({ data: { content: mockTokens }, isLoading: false, isError: false }),
    useCreateMcpTokenMutation: () => [(args: unknown) => ({ unwrap: () => mockCreate(args) }), { isLoading: false }],
    useRevokeMcpTokenMutation: () => [(args: unknown) => ({ unwrap: () => mockRevoke(args) })],
}));

const LAPTOP: McpToken = {
    id: 5,
    name: "Laptop",
    tokenEnding: "x9Qz",
    canWrite: true,
    createdDate: "2026-12-01T10:00:00",
    // Already the next day on the club's clock.
    expiresAt: "2027-03-01T20:00:00",
};
const messageApi = { success: jest.fn(), warning: jest.fn() } as any;
const show = () => render(<AiTokensPanel messageApi={messageApi} />);

beforeEach(() => {
    jest.clearAllMocks();
    mockRoles = ["COORDINATOR"];
    mockTokens = [];
});

it("creates a read-only token unless changes are allowed, and shows it once made", async () => {
    mockCreate.mockResolvedValue({ content: { ...LAPTOP, token: "brfc_mcp_secret" } });
    show();
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: " Laptop " } });
    fireEvent.click(screen.getByRole("button", { name: "Create token" }));

    expect(await screen.findByText("brfc_mcp_secret")).toBeInTheDocument();
    expect(mockCreate).toHaveBeenCalledWith({ name: "Laptop", validDays: 90, canWrite: false });
});

it("copies a ready-made Claude Code command", async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    mockCreate.mockResolvedValue({ content: { ...LAPTOP, token: "brfc_mcp_secret" } });
    show();
    fireEvent.change(screen.getByLabelText("Name"), { target: { value: "Laptop" } });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Create token" }));
    fireEvent.click(await screen.findByRole("button", { name: /Claude Code command/ }));

    await waitFor(() => expect(writeText).toHaveBeenCalled());
    expect(writeText.mock.calls[0][0]).toMatch(/\/mcp --header "Authorization: Bearer brfc_mcp_secret"$/);
    expect(mockCreate.mock.calls[0][0].canWrite).toBe(true);
});

it("does not offer changes to a plain player", () => {
    mockRoles = ["PLAYER"];
    show();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.getByText("You have no tokens yet.")).toBeInTheDocument();
});

it("lists tokens in club time and revokes one after asking", async () => {
    mockTokens = [LAPTOP];
    mockRevoke.mockResolvedValue({});
    show();
    expect(screen.getByText(/…x9Qz · Can make changes · Ends 02 Mar 2027 · Not used yet/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Revoke Laptop" }));
    expect(mockRevoke).not.toHaveBeenCalled();
    const asked = await screen.findAllByRole("button", { name: /Revoke/ });
    fireEvent.click(asked.find((b) => b.className.includes("primary"))!);
    await waitFor(() => expect(mockRevoke).toHaveBeenCalledWith({ id: 5 }));
});
