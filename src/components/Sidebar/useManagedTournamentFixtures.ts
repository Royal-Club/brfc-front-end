import { useEffect, useMemo } from "react";
import { useDispatch, useSelector } from "react-redux";
import { fixturesApi } from "../../state/features/fixtures/fixturesSlice";
import { IFixture, MatchStatus } from "../../state/features/fixtures/fixtureTypes";
import { useGetTournamentsQuery } from "../../state/features/tournaments/tournamentsSlice";
import { IoTournamentSingleSummaryType } from "../../state/features/tournaments/tournamentTypes";
import type { AppDispatch } from "../../state/store";
import { formatRelativeDay, serverTime } from "../../utils/matchTime";

/**
 * The store as the fixtures API sees it. The store's own RootState types the api slice before any
 * endpoints are injected, so it does not match; at runtime it is this same slice.
 */
type FixturesCacheState = Parameters<ReturnType<typeof fixturesApi.endpoints.getFixtures.select>>[0];

/**
 * The tournaments a manager still has matches to run in. Concluded ones drop out.
 *
 * The server calls a tournament ONGOING only while one of its matches is being played; between
 * two matches on the day it is UPCOMING again. So both count, and "matchday" below is what tells
 * a tournament being played today from one still weeks away.
 */
const RUNNING_STATUSES = ["ONGOING", "UPCOMING"] as const;

/** On matchday a match can change any minute; before it, hardly at all. */
const MATCHDAY_POLL_MS = 30_000;
const LATER_POLL_MS = 5 * 60_000;

/** Picks up a tournament that has just been created, rescheduled or concluded. */
const TOURNAMENT_LIST_POLL_MS = 5 * 60_000;

/** Matches that have been played or are being played: a sign the tournament is under way. */
const UNDER_WAY_MATCH_STATUSES: string[] = [MatchStatus.ONGOING, MatchStatus.PAUSED, MatchStatus.COMPLETED];

export interface ManagedTournament {
  tournament: IoTournamentSingleSummaryType;
  status: (typeof RUNNING_STATUSES)[number];
  /** Being played: a match is live, it is the tournament's day, or some matches are done already. */
  inPlay: boolean;
  /** Undefined until the first answer arrives. */
  fixtures: IFixture[] | undefined;
  failed: boolean;
}

const statusOf = (t: IoTournamentSingleSummaryType) => (t.tournamentStatus ?? "").toUpperCase();

/** Position in RUNNING_STATUSES, or -1 for any other status. */
const runningRank = (t: IoTournamentSingleSummaryType) =>
  (RUNNING_STATUSES as readonly string[]).indexOf(statusOf(t));

const isMatchday = (t: IoTournamentSingleSummaryType) =>
  statusOf(t) === "ONGOING" || formatRelativeDay(t.tournamentDate) === "Today";

/**
 * The upcoming and ongoing tournaments with their fixtures, for the people who run the matches.
 * Ongoing first, then upcoming with the nearest first. Fetches nothing when `enabled` is false.
 *
 * The fixtures are the same cached queries the tournament pages use, so a start, a goal or a
 * completion made in this browser shows here at once; polling brings in other people's changes.
 */
export function useManagedTournamentFixtures(enabled: boolean): ManagedTournament[] {
  const dispatch = useDispatch<AppDispatch>();

  // The same arguments as the Match Center, so both read one cached list.
  const { data } = useGetTournamentsQuery(
    { offSet: 0, pageSize: 200, sortedBy: "tournamentDate", sortDirection: "DESC" },
    { skip: !enabled, pollingInterval: TOURNAMENT_LIST_POLL_MS },
  );

  const running = useMemo(() => {
    const list = data?.content?.tournaments ?? [];
    return list
      .filter((t) => runningRank(t) >= 0)
      .sort((a, b) => {
        const byStatus = runningRank(a) - runningRank(b);
        if (byStatus !== 0) return byStatus;
        return (serverTime(a.tournamentDate) || 0) - (serverTime(b.tournamentDate) || 0);
      });
  }, [data]);

  // Changes only when the set of tournaments or how often to ask does, not on every refetch.
  const watchKey = running.map((t) => `${t.id}:${isMatchday(t) ? "now" : "later"}`).join(",");

  useEffect(() => {
    if (!enabled || running.length === 0) return;
    const subscriptions = running.map((t) =>
      dispatch(
        fixturesApi.endpoints.getFixtures.initiate(
          { tournamentId: t.id },
          { subscriptionOptions: { pollingInterval: isMatchday(t) ? MATCHDAY_POLL_MS : LATER_POLL_MS } },
        ),
      ),
    );
    return () => subscriptions.forEach((subscription) => subscription.unsubscribe());
    // watchKey stands for `running`, which is a new array on every refetch of the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dispatch, enabled, watchKey]);

  const results = useSelector(
    (state: FixturesCacheState) =>
      running.map((t) => fixturesApi.endpoints.getFixtures.select({ tournamentId: t.id })(state)),
    (a, b) =>
      a.length === b.length &&
      a.every((r, i) => r.data === b[i].data && r.isError === b[i].isError),
  );

  return useMemo(
    () =>
      running.map((tournament, i) => {
        const fixtures = results[i]?.data?.content;
        const underWay = (fixtures ?? []).some((f) =>
          UNDER_WAY_MATCH_STATUSES.includes(String(f.matchStatus).toUpperCase()),
        );
        return {
          tournament,
          status: statusOf(tournament) as ManagedTournament["status"],
          inPlay: isMatchday(tournament) || underWay,
          fixtures,
          failed: Boolean(results[i]?.isError),
        };
      }),
    [running, results],
  );
}
