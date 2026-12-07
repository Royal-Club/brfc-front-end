import IFootballPosition from "../../../interfaces/IFootballPosition";
import IPlayer from "../../../interfaces/IPlayer";
import apiSlice from "../../api/apiSlice";
import { BasicResType } from "../../responesTypes";

const apiWithTags = apiSlice.enhanceEndpoints({
    // auth, playerPauses and contributionReport belong to other slices; listed so the status
    // change below can invalidate them whichever slice happens to load first.
    addTagTypes: ["player", "auth", "playerPauses", "contributionReport"],
});

export interface PlayerList extends BasicResType {
    content: IPlayer[];
}

export interface PlayerPositions extends BasicResType {
    content: IFootballPosition[];
}

export interface GoalkeepingHistoryRecord {
    playerId: number;
    playerName: string;
    roundNumber: number;
    playedDate: string;
}

export interface PlayerGoalkeepingHistoryResType extends BasicResType {
    content: GoalkeepingHistoryRecord[];
}

/** What a new player is registered with. Mobile and photo are optional; the rest is required. */
export interface PlayerRegistration {
    name: string;
    email: string;
    employeeId: string;
    skypeId: string;
    mobileNo?: string;
    /** A FootballPosition name; "UNASSIGNED" when it isn't known yet. */
    playingPosition: string;
    photoKey?: string;
}

export interface PlayerPhotoPresignResponse extends BasicResType {
    content: {
        key: string;
        url: string;
        uploadUrl: string;
        expiresInSeconds: number;
    };
}

export const playerApi = apiWithTags.injectEndpoints({
    endpoints: (builder) => ({
        getPlayers: builder.query<PlayerList, void>({
            query: () => "players",
        }),

        getPlayerPositions: builder.query<PlayerPositions, void>({
            query: () => "football-positions",
        }),

        getPlayerGoalkeepingHistory: builder.query<PlayerGoalkeepingHistoryResType, { playerId: number }>({
            query: ({ playerId }) => `players/goalkeeping-history?playerId=${playerId}`,
            providesTags: ["player"],
        }),

        getMyGoalkeepingHistory: builder.query<PlayerGoalkeepingHistoryResType, void>({
            query: () => "players/goalkeeping-history",
            providesTags: ["player"],
        }),

        /** Registers a player. The server sets their starting password and leaves them inactive. */
        registerPlayer: builder.mutation<BasicResType, PlayerRegistration>({
            query: (body) => ({ url: "players", method: "POST", body }),
        }),

        /**
         * Puts a player on or off the roster. Switching someone off also puts them on hold from this
         * month, so the holds have to refetch; switching them back on leaves any hold alone.
         */
        setPlayerActive: builder.mutation<BasicResType, { id: number; active: boolean }>({
            query: ({ id, active }) => ({ url: `players/${id}/status?active=${active}`, method: "PUT" }),
            invalidatesTags: ["auth", "playerPauses", "contributionReport"],
        }),

        presignPlayerPhotoUpload: builder.mutation<PlayerPhotoPresignResponse, { fileName: string; contentType: string }>({
            query: ({ fileName, contentType }) => ({
                url: `files/player-photos/presign?fileName=${encodeURIComponent(fileName)}&contentType=${encodeURIComponent(contentType)}`,
                method: "POST",
            }),
        }),
    }),
});

export const {
    useGetPlayersQuery,
    useGetPlayerPositionsQuery,
    useGetPlayerGoalkeepingHistoryQuery,
    useGetMyGoalkeepingHistoryQuery,
    usePresignPlayerPhotoUploadMutation,
    useRegisterPlayerMutation,
    useSetPlayerActiveMutation,
} = playerApi;
