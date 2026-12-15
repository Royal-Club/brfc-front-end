import apiSlice from "../../api/apiSlice";
import {
  AwardPeriod,
  IApiEnvelope,
  IMatchDayMotm,
  IMatchPoints,
  IMonthlyAward,
  IPendingMotm,
  IPeriodAward,
  IPlayerBadges,
  IPlayerPointsSummary,
  IPointRule,
  IPointsAuditEntry,
  IMonthTrendRow,
  IRankings,
  IRecalculation,
} from "./pointsTypes";

const apiWithTags = apiSlice.enhanceEndpoints({
  addTagTypes: ["points"],
});

const unwrap = <T,>(response: IApiEnvelope<T>): T => response.content;

/** "?month=2026-11", or nothing for all time. */
const monthQuery = (month?: string | null) => (month ? `?month=${encodeURIComponent(month)}` : "");

/**
 * Every query here reads derived data, so one tag covers them: any decision or recalculation
 * refetches what is on screen. Match pages also refetch their points when the events change.
 */
export const pointsApi = apiWithTags.injectEndpoints({
  endpoints: (builder) => ({
    getPointRules: builder.query<IPointRule[], void>({
      query: () => ({ url: "/points/rules" }),
      transformResponse: unwrap<IPointRule[]>,
      keepUnusedDataFor: 3600,
    }),

    /** A month's ranking, a season's (a calendar year, "2026"), or all time with neither. */
    getRankings: builder.query<IRankings, { month?: string | null; season?: string | null }>({
      query: ({ month, season }) => ({
        url: `/points/rankings${season ? `?season=${encodeURIComponent(season)}` : monthQuery(month)}`,
      }),
      transformResponse: unwrap<IRankings>,
      providesTags: ["points"],
    }),

    /** The club's numbers month by month, oldest first, ending with the month {@code to}. */
    getPointsTrend: builder.query<IMonthTrendRow[], { to: string; months: number }>({
      query: ({ to, months }) => ({ url: `/points/trend?to=${encodeURIComponent(to)}&months=${months}` }),
      transformResponse: unwrap<IMonthTrendRow[]>,
      providesTags: ["points"],
    }),

    /** Every Man of the Match of the latest match day, first match first; null before any match is completed. */
    getLatestDayMotm: builder.query<IMatchDayMotm | null, void>({
      query: () => ({ url: "/points/motm/latest-day" }),
      transformResponse: unwrap<IMatchDayMotm | null>,
      providesTags: ["points"],
    }),

    getPlayerPoints: builder.query<IPlayerPointsSummary, { playerId: number; month?: string | null }>({
      query: ({ playerId, month }) => ({ url: `/points/players/${playerId}${monthQuery(month)}` }),
      transformResponse: unwrap<IPlayerPointsSummary>,
      providesTags: ["points"],
    }),

    getMatchPoints: builder.query<IMatchPoints, { matchId: number }>({
      query: ({ matchId }) => ({ url: `/points/matches/${matchId}` }),
      transformResponse: unwrap<IMatchPoints>,
      providesTags: ["points"],
    }),

    selectMotm: builder.mutation<IMatchPoints, { matchId: number; playerId: number; note?: string }>({
      query: ({ matchId, playerId, note }) => ({
        url: `/points/matches/${matchId}/motm`,
        method: "PUT",
        body: { playerId, note: note || null },
      }),
      transformResponse: unwrap<IMatchPoints>,
      invalidatesTags: ["points"],
    }),

    /** Shares the award between every player the rules leave level, in place of picking one. */
    shareMotm: builder.mutation<IMatchPoints, { matchId: number; note?: string }>({
      query: ({ matchId, note }) => ({
        url: `/points/matches/${matchId}/motm/share`,
        method: "PUT",
        body: { note: note || null },
      }),
      transformResponse: unwrap<IMatchPoints>,
      invalidatesTags: ["points"],
    }),

    /** Matches waiting for the scorer to settle a tie, newest first. For whoever runs matches. */
    getPendingMotm: builder.query<IPendingMotm[], void>({
      query: () => ({ url: "/points/motm/pending" }),
      transformResponse: unwrap<IPendingMotm[]>,
      providesTags: ["points"],
    }),

    resetMotm: builder.mutation<IMatchPoints, { matchId: number }>({
      query: ({ matchId }) => ({ url: `/points/matches/${matchId}/motm`, method: "DELETE" }),
      transformResponse: unwrap<IMatchPoints>,
      invalidatesTags: ["points"],
    }),

    recalculateMatchPoints: builder.mutation<IMatchPoints, { matchId: number }>({
      query: ({ matchId }) => ({ url: `/points/matches/${matchId}/recalculate`, method: "POST" }),
      transformResponse: unwrap<IMatchPoints>,
      invalidatesTags: ["points"],
    }),

    recalculateAllPoints: builder.mutation<IRecalculation, void>({
      query: () => ({ url: "/points/recalculate", method: "POST" }),
      transformResponse: unwrap<IRecalculation>,
      invalidatesTags: ["points"],
    }),

    getAwards: builder.query<IMonthlyAward[], void>({
      query: () => ({ url: "/points/awards" }),
      transformResponse: unwrap<IMonthlyAward[]>,
      providesTags: ["points"],
    }),

    getLatestAward: builder.query<IMonthlyAward | null, void>({
      query: () => ({ url: "/points/awards/latest" }),
      transformResponse: unwrap<IMonthlyAward | null>,
      providesTags: ["points"],
    }),

    getAward: builder.query<IMonthlyAward, { month: string }>({
      query: ({ month }) => ({ url: `/points/awards/${month}` }),
      transformResponse: unwrap<IMonthlyAward>,
      providesTags: ["points"],
    }),

    calculateAward: builder.mutation<IMonthlyAward, { month: string }>({
      query: ({ month }) => ({ url: `/points/awards/${month}/calculate`, method: "POST" }),
      transformResponse: unwrap<IMonthlyAward>,
      invalidatesTags: ["points"],
    }),

    publishAward: builder.mutation<IMonthlyAward, { month: string }>({
      query: ({ month }) => ({ url: `/points/awards/${month}/publish`, method: "POST" }),
      transformResponse: unwrap<IMonthlyAward>,
      invalidatesTags: ["points"],
    }),

    orderAwardTie: builder.mutation<IMonthlyAward, { month: string; playerIds: number[] }>({
      query: ({ month, playerIds }) => ({
        url: `/points/awards/${month}/tie-order`,
        method: "PUT",
        body: { playerIds },
      }),
      transformResponse: unwrap<IMonthlyAward>,
      invalidatesTags: ["points"],
    }),

    /** The latest days or weeks with completed matches, newest first: the running one leads. */
    getPeriodAwards: builder.query<IPeriodAward[], { period: AwardPeriod; limit?: number }>({
      query: ({ period, limit }) => ({
        url: `/points/period-awards/${period.toLowerCase()}${limit ? `?limit=${limit}` : ""}`,
      }),
      transformResponse: unwrap<IPeriodAward[]>,
      providesTags: ["points"],
    }),

    /** The day or week holding a match day (yyyy-MM-dd), with every player's place in it. */
    getPeriodAward: builder.query<IPeriodAward, { period: AwardPeriod; day: string }>({
      query: ({ period, day }) => ({ url: `/points/period-awards/${period.toLowerCase()}/${encodeURIComponent(day)}` }),
      transformResponse: unwrap<IPeriodAward>,
      providesTags: ["points"],
    }),

    getPlayerBadges: builder.query<IPlayerBadges, { playerId: number }>({
      query: ({ playerId }) => ({ url: `/points/players/${playerId}/badges` }),
      transformResponse: unwrap<IPlayerBadges>,
      providesTags: ["points"],
    }),

    getPointsAudit: builder.query<IPointsAuditEntry[], { matchId?: number; month?: string }>({
      query: ({ matchId, month }) => {
        const params = new URLSearchParams();
        if (matchId) params.append("matchId", String(matchId));
        if (month) params.append("month", month);
        const qs = params.toString();
        return { url: `/points/audit${qs ? `?${qs}` : ""}` };
      },
      transformResponse: unwrap<IPointsAuditEntry[]>,
      providesTags: ["points"],
    }),
  }),
});

export const {
  useGetPointRulesQuery,
  useGetRankingsQuery,
  useGetPointsTrendQuery,
  useGetLatestDayMotmQuery,
  useGetPlayerPointsQuery,
  useGetMatchPointsQuery,
  useSelectMotmMutation,
  useShareMotmMutation,
  useGetPendingMotmQuery,
  useResetMotmMutation,
  useRecalculateMatchPointsMutation,
  useRecalculateAllPointsMutation,
  useGetAwardsQuery,
  useGetLatestAwardQuery,
  useGetAwardQuery,
  useCalculateAwardMutation,
  usePublishAwardMutation,
  useOrderAwardTieMutation,
  useGetPeriodAwardsQuery,
  useGetPeriodAwardQuery,
  useGetPlayerBadgesQuery,
  useGetPointsAuditQuery,
} = pointsApi;
