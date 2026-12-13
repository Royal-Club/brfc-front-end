import React, { useMemo, useState } from "react";
import { ConfigProvider, Select, Skeleton } from "antd";
import { BarChartOutlined, ReloadOutlined } from "@ant-design/icons";
import { useSelector } from "react-redux";
import useIsMobile from "../../hooks/useIsMobile";
import { useGetPlayerStatisticsQuery } from "../../state/features/statistics/statisticsSlice";
import { useGetTournamentSessionsQuery, useGetTournamentsByYearQuery } from "../../state/features/tournaments/tournamentsSlice";
import { useGetPlayersQuery } from "../../state/features/player/playerSlice";
import { selectLoginInfo } from "../../state/slices/loginInfoSlice";
import { toAbsolutePlayerPhotoUrl } from "../../utils/playerPhotoUtils";
import { PANEL_THEME } from "../../theme/panelTheme";
import StadiumHeader, { SectionHeading } from "../CommonAtoms/StadiumHeader";
import ClubPager from "../CommonAtoms/ClubPager";
import StatLeaders from "./StatLeaders";
import StatsLeaderboard from "./StatsLeaderboard";
import { StatKey, rankBy, sortOf } from "./playerStatsBoard";
import "./PlayerStatistics.css";

/**
 * Every player in one request, ranked here: the leader tiles re-rank the table without a round
 * trip, and need the whole squad to find each stat's leader. The server's default of 100 is
 * about the size of the club already.
 */
const STATS_LIMIT = 500;

/** Players a page the pager offers. */
const PAGE_SIZES = [10, 20, 50];

/** The positions the server filters by, grouped by line of the team. */
const POSITION_OPTIONS = [
  { label: "Goalkeeper", options: [{ value: "GOALKEEPER", label: "Goalkeeper" }] },
  {
    label: "Defence",
    options: [
      { value: "RIGHT_BACK", label: "Right Back" },
      { value: "LEFT_BACK", label: "Left Back" },
      { value: "CENTER_BACK_1", label: "Center Back 1" },
      { value: "CENTER_BACK_2", label: "Center Back 2" },
    ],
  },
  {
    label: "Midfield",
    options: [
      { value: "DEFENSIVE_MIDFIELD", label: "Defensive Midfield" },
      { value: "CENTRAL_MIDFIELD", label: "Central Midfield" },
      { value: "ATTACKING_MIDFIELD", label: "Attacking Midfield" },
    ],
  },
  {
    label: "Attack",
    options: [
      { value: "RIGHT_WING_FORWARD", label: "Right Wing/Forward" },
      { value: "LEFT_WING_FORWARD", label: "Left Wing/Forward" },
      { value: "STRIKER", label: "Striker" },
    ],
  },
  { label: "Other", options: [{ value: "UNASSIGNED", label: "Unassigned" }] },
];

const PlayerStatistics: React.FC = () => {
  const isMobile = useIsMobile(576);
  const myId = Number(useSelector(selectLoginInfo).userId) || undefined;

  const [season, setSeason] = useState<string | undefined>(undefined);
  const [tournamentId, setTournamentId] = useState<number | undefined>(undefined);
  const [position, setPosition] = useState<string | undefined>(undefined);
  const [sortKey, setSortKey] = useState<StatKey>("goalsAndAssists");
  const [page, setPage] = useState(1);
  // Web: 20 players a page. Phones: 10, one under another.
  const [pageSize, setPageSize] = useState(isMobile ? 10 : 20);

  const { data: sessionsData, isLoading: sessionsLoading } = useGetTournamentSessionsQuery();
  const { data: tournamentsData, isLoading: tournamentsLoading } = useGetTournamentsByYearQuery(
    { year: season || "" },
    { skip: !season }
  );
  const { data, isLoading, isFetching, isError, refetch } = useGetPlayerStatisticsQuery({
    tournamentId,
    position,
    limit: STATS_LIMIT,
  });

  // The players list carries the photos; the stats do not, so they are joined by id.
  const { data: playersData } = useGetPlayersQuery();
  const photos = useMemo(() => {
    const byId: Record<number, string | undefined> = {};
    playersData?.content?.forEach((player) => {
      byId[player.id] = toAbsolutePlayerPhotoUrl(player.photoUrl);
    });
    return byId;
  }, [playersData]);

  const rows = useMemo(() => data?.content ?? [], [data]);
  const ranked = useMemo(() => rankBy(rows, sortKey), [rows, sortKey]);
  const best = ranked[0]?.row.statistics[sortKey] ?? 0;
  const lastPage = Math.max(1, Math.ceil(ranked.length / pageSize));
  // A filter can shrink the list under the page being read.
  const currentPage = Math.min(page, lastPage);
  const shown = ranked.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const filtered = Boolean(season || tournamentId || position);

  const changeSort = (key: StatKey) => {
    setSortKey(key);
    setPage(1);
  };

  const reset = () => {
    setSeason(undefined);
    setTournamentId(undefined);
    setPosition(undefined);
    setSortKey("goalsAndAssists");
    setPage(1);
  };

  // ─── Header: the filters sit on the pitch beside the title ────────────────
  const header = (
    <StadiumHeader icon={<BarChartOutlined />} kicker="Club stats" title="Player statistics">
      <ConfigProvider theme={PANEL_THEME}>
        <div className="ps-filters" role="group" aria-label="Filter the statistics">
          <Select
            className="ps-filter ps-filter--season"
            aria-label="Season"
            placeholder="All seasons"
            value={season}
            onChange={(value) => {
              setSeason(value);
              setTournamentId(undefined);
              setPage(1);
            }}
            loading={sessionsLoading}
            allowClear
            options={sessionsData?.content?.map((year) => ({ value: year, label: year }))}
          />
          <Select
            className="ps-filter ps-filter--tournament"
            aria-label="Tournament"
            placeholder={season ? "All tournaments" : "Pick a season first"}
            value={tournamentId}
            onChange={(value) => {
              setTournamentId(value);
              setPage(1);
            }}
            loading={tournamentsLoading}
            disabled={!season}
            allowClear
            showSearch
            optionFilterProp="label"
            options={tournamentsData?.content?.map((tournament) => ({ value: tournament.id, label: tournament.name }))}
          />
          <Select
            className="ps-filter ps-filter--position"
            aria-label="Position"
            placeholder="All positions"
            value={position}
            onChange={(value) => {
              setPosition(value);
              setPage(1);
            }}
            allowClear
            options={POSITION_OPTIONS}
          />
          <button type="button" className="ps-reset" onClick={reset} disabled={!filtered && sortKey === "goalsAndAssists"}>
            <ReloadOutlined /> Reset
          </button>
        </div>
      </ConfigProvider>
    </StadiumHeader>
  );

  let board: React.ReactNode;
  if (isLoading) {
    board = (
      // The dark palette, so the skeleton shows on the navy panel in the light theme too.
      <ConfigProvider theme={PANEL_THEME}>
        <div className="ps-board" role="status" aria-label="Loading statistics">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="ps-row ps-row--skeleton">
              <Skeleton active avatar={{ size: 40 }} title={{ width: "30%" }} paragraph={false} />
            </div>
          ))}
        </div>
      </ConfigProvider>
    );
  } else if (isError) {
    board = (
      <div className="ps-empty">
        <span className="ps-empty__text">Couldn't load the statistics.</span>
        <button type="button" className="ps-empty__btn" onClick={() => refetch()}>
          Try again
        </button>
      </div>
    );
  } else if (ranked.length === 0) {
    board = (
      <div className="ps-empty">
        <span className="ps-empty__text">
          {filtered ? "No player statistics for these filters." : "No player statistics yet."}
        </span>
        {filtered && (
          <button type="button" className="ps-empty__btn" onClick={reset}>
            Show everyone
          </button>
        )}
      </div>
    );
  } else {
    board = (
      <div className={isFetching ? "ps-board is-fetching" : "ps-board"} aria-busy={isFetching}>
        <StatsLeaderboard rows={shown} sortKey={sortKey} best={best} photos={photos} meId={myId} />
        {/* Only once there is more than the smallest page to page through. */}
        {ranked.length > PAGE_SIZES[0] && (
          <ClubPager
            label="Leaderboard pages"
            page={currentPage}
            pageSize={pageSize}
            total={ranked.length}
            noun="players"
            onPage={setPage}
            pageSizes={PAGE_SIZES}
            onPageSize={(size) => {
              setPageSize(size);
              setPage(1);
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="ps-page">
      {header}
      {!isLoading && !isError && rows.length > 0 && (
        <StatLeaders rows={rows} sortKey={sortKey} onSort={changeSort} photos={photos} />
      )}
      <section aria-labelledby="ps-board-title">
        <SectionHeading
          id="ps-board-title"
          title="Leaderboard"
          count={isLoading ? undefined : ranked.length}
          extra={`Ranked by ${sortOf(sortKey).label.toLowerCase()}`}
        />
        {board}
      </section>
    </div>
  );
};

export default PlayerStatistics;
