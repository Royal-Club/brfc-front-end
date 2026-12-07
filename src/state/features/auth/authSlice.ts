import IPlayer from "../../../interfaces/IPlayer";
import apiSlice from "../../api/apiSlice";
import { BasicResType } from "../../responesTypes";

const apiWithTags = apiSlice.enhanceEndpoints({
    addTagTypes: ["auth"],
});

export interface LoginResType extends BasicResType {
    content: {
        token: string;
        /** Exchanged at `auth/refresh` once `token` expires; see `sessionManager`. */
        refreshToken: string;
        /** Access-token lifetime in seconds, as reported by the server. */
        expiresIn: number;
        username: string;
        email: string;
        userId: string;
        roles: string[];
        resetPassword?: boolean;
    };
}

export interface PlayerProfileResType extends BasicResType {
    content: IPlayer;
}

export const tournamentsApi = apiWithTags.injectEndpoints({
    endpoints: (build) => ({
        login: build.mutation<
            LoginResType,
            {
                email: string;
                password: string;
            }
        >({
            query: (data) => ({
                url: "auth/login",
                method: "POST",
                body: data,
            }),
        }),
        changePassword: build.mutation<BasicResType, any>({
            query: (data) => ({
                url: "auth/change-password",
                method: "PUT",
                body: data,
            }),
        }),
        getUserProfile: build.query<
            PlayerProfileResType,
            {
                id: string;
            }
        >({
            query: ({ id }) => `/players/${id}`,
            providesTags: ["auth"],
        }),
        updatePlayerData: build.mutation<
            BasicResType,
            {
                id: number;
                data: {
                    name: string;
                    email: string;
                    mobileNo: string;
                    skypeId: string;
                    playerPosition?: string;
                    employeeId: string;
                    playingPosition?: string;
                    profilePhoto?: string;
                    /** A newly uploaded photo. Left out, the current photo stays. */
                    photoKey?: string;
                    /** Admins only. Left out, the player's goalkeeper-rotation setting stays. */
                    gkEligible?: boolean;
                };
            }
        >({
            query: ({ id, data }) => ({
                url: `players/${id}`,
                method: "PUT",
                body: data,
            }),
            invalidatesTags: ["auth"],
        }),
        updatePlayerPhoto: build.mutation<
            PlayerProfileResType,
            { id: number; photoKey: string }
        >({
            query: ({ id, photoKey }) => ({
                url: `players/${id}/photo`,
                method: "PATCH",
                body: { photoKey },
            }),
            invalidatesTags: ["auth"],
        }),
        resetPlayerPassword: build.mutation<BasicResType, {
            email: string,
            newPassword: string
        }>({  
            query: (
                { email, newPassword }
            ) => ({
                url: "auth/reset-password",
                method: "PUT",
                body: { email, newPassword },
            }),
        })
    }),
});

export const {
    useLoginMutation,
    useChangePasswordMutation,
    useGetUserProfileQuery,
    useUpdatePlayerDataMutation,
    useUpdatePlayerPhotoMutation,
    useResetPlayerPasswordMutation
} = tournamentsApi;
