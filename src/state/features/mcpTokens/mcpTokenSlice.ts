import apiSlice from "../../api/apiSlice";
import { BasicResType } from "../../responesTypes";

/** A member's token for an AI assistant to use the club's MCP server as them. */
export interface McpToken {
    id: number;
    name: string;
    /** Its last characters, to tell one from another. */
    tokenEnding: string;
    canWrite: boolean;
    createdDate: string;
    expiresAt: string;
    lastUsedAt?: string;
    /** The token itself: only in the answer that creates it, never again. */
    token?: string;
}

const apiWithTags = apiSlice.enhanceEndpoints({ addTagTypes: ["mcpTokens"] });

export const mcpTokensApi = apiWithTags.injectEndpoints({
    endpoints: (builder) => ({
        getMyMcpTokens: builder.query<BasicResType & { content: McpToken[] }, void>({
            query: () => "mcp-tokens",
            providesTags: ["mcpTokens"],
        }),
        createMcpToken: builder.mutation<
            BasicResType & { content: McpToken },
            { name: string; canWrite: boolean; validDays: number }
        >({
            query: (body) => ({ url: "mcp-tokens", method: "POST", body }),
            invalidatesTags: ["mcpTokens"],
        }),
        revokeMcpToken: builder.mutation<BasicResType, { id: number }>({
            query: ({ id }) => ({ url: `mcp-tokens/${id}`, method: "DELETE" }),
            invalidatesTags: ["mcpTokens"],
        }),
    }),
});

export const { useGetMyMcpTokensQuery, useCreateMcpTokenMutation, useRevokeMcpTokenMutation } = mcpTokensApi;
