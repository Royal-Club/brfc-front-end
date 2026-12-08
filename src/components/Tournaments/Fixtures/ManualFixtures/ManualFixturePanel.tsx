import React, { useEffect, useState } from "react";
import { Tabs, Spin, Card, Alert, Button, Typography } from "antd";
import {
  AppstoreOutlined,
  NodeIndexOutlined,
  UnorderedListOutlined,
  BarChartOutlined,
  TrophyOutlined,
  CalendarOutlined,
  PlusOutlined,
  ThunderboltOutlined,
} from "@ant-design/icons";
import { useSelector, useDispatch } from "react-redux";
import { RootState } from "../../../../state/store";
import { useGetTournamentStructureQuery } from "../../../../state/features/manualFixtures/manualFixturesSlice";
import { setActiveTab } from "../../../../state/features/manualFixtures/manualFixturesUISlice";
import {
  RoundStatus,
  RoundType,
  TournamentRoundResponse,
} from "../../../../state/features/manualFixtures/manualFixtureTypes";
import { selectLoginInfo } from "../../../../state/slices/loginInfoSlice";
import { canManageFixtures } from "../../../../utils/roleUtils";
import {
  WEEKLY_GROUP_NAME,
  WEEKLY_MAX_TEAMS,
  WEEKLY_MIN_TEAMS,
  WEEKLY_ROUND_NAME,
} from "../../../../utils/weeklySchedule";
import OverviewTab from "./Tabs/OverviewTab";
import StatisticsTab from "./Tabs/StatisticsTab";
import InteractiveTournamentTab from "./Tabs/InteractiveTournamentTab";
import MatchesTab from "./Tabs/MatchesTab";
import WeeklySetupCard, { WeeklySetupExisting } from "./WeeklySetupCard";
import AddWeeklyMatchModal from "./AddWeeklyMatchModal";
import ScheduleExport from "./ScheduleExport";
import type { Team } from "../../tournamentTypes";

interface ManualFixturePanelProps {
  tournamentId: number;
  /** The squads, players included: the schedule image lists them. */
  teams: Team[];
}

interface WeeklySession {
  teams: Array<{ teamId: number; teamName: string }>;
  matchCount: number;
  completedCount: number;
  /** Set while the setup can still be replaced: not started and nothing played. */
  replaceable: WeeklySetupExisting | null;
}

/**
 * The weekly session the setup card made, if this tournament has one: its single round and league
 * group. The server checks again before replacing or adding to it (WeeklyFixtureService).
 */
function findWeeklySession(rounds: TournamentRoundResponse[]): WeeklySession | null {
  if (rounds.length !== 1) return null;
  const round = rounds[0];
  const groups = round.groups ?? [];
  const isWeeklyShape =
    round.roundName === WEEKLY_ROUND_NAME &&
    round.roundType === RoundType.GROUP_BASED &&
    groups.length === 1 &&
    groups[0].groupName === WEEKLY_GROUP_NAME &&
    !round.sourceRoundIds?.length &&
    !round.advancementRule;
  if (!isWeeklyShape) return null;

  // The server sends a group's teams with the team's own id in `id`.
  const teams = (groups[0].teams ?? []).flatMap((t) => {
    const teamId = t.teamId ?? t.id;
    return typeof teamId === "number" ? [{ teamId, teamName: t.teamName ?? "" }] : [];
  });
  const replaceable =
    round.status === RoundStatus.NOT_STARTED && round.totalMatches > 0 && round.completedMatches === 0
      ? {
          matchCount: round.totalMatches,
          teamIds: teams.map((t) => t.teamId),
          startDate: round.startDate,
          endDate: round.endDate,
        }
      : null;
  return {
    teams,
    matchCount: round.totalMatches,
    completedCount: round.completedMatches,
    replaceable,
  };
}

export default function ManualFixturePanel({
  tournamentId,
  teams,
}: ManualFixturePanelProps) {
  const dispatch = useDispatch();

  const activeTab = useSelector((state: RootState) => state.manualFixturesUI.activeTab);

  const {
    data: structureData,
    isLoading,
    refetch,
  } = useGetTournamentStructureQuery({ tournamentId });

  const tournamentStructure = structureData?.content;

  // Weekly sessions (2 to 4 teams) can be set up in one step instead of through the round editor,
  // and given extra matches afterwards.
  const loginInfo = useSelector(selectLoginInfo);
  const canManage = canManageFixtures(loginInfo.roles);
  /** The manager chose to build rounds by hand; they can switch back while nothing is built. */
  const [buildingManually, setBuildingManually] = useState(false);
  /** Set up a moment ago: the refreshed structure with its round is on its way. */
  const [weeklyJustCreated, setWeeklyJustCreated] = useState(false);
  const [weeklyRedoOpen, setWeeklyRedoOpen] = useState(false);
  const [addMatchOpen, setAddMatchOpen] = useState(false);
  const rounds = tournamentStructure?.rounds ?? [];
  const weeklyTeamCount = teams.length >= WEEKLY_MIN_TEAMS && teams.length <= WEEKLY_MAX_TEAMS;
  const concluded = tournamentStructure?.status === "CONCLUDED";
  // The one-step setup only starts from an empty tournament, so it is offered until something is
  // built, whichever way.
  const weeklySetupPossible =
    canManage &&
    weeklyTeamCount &&
    !concluded &&
    !weeklyJustCreated &&
    !!tournamentStructure &&
    rounds.length === 0 &&
    !tournamentStructure.totalMatches;
  const offerWeeklySetup = weeklySetupPossible && !buildingManually;
  // Everyone sees the session and can download its schedule; changing it is for managers.
  const weeklySession = tournamentStructure ? findWeeklySession(rounds) : null;
  const weeklySetup = canManage ? weeklySession?.replaceable ?? null : null;

  // Once the new round shows up, the setup is ordinary state again: if it is ever all deleted, the
  // card is offered afresh.
  useEffect(() => {
    if (rounds.length > 0) setWeeklyJustCreated(false);
  }, [rounds.length]);

  const onWeeklySetupDone = () => {
    // Hide the card now rather than when the refreshed structure arrives, so it can't be sent twice.
    setWeeklyJustCreated(true);
    setBuildingManually(false);
    setWeeklyRedoOpen(false);
    dispatch(setActiveTab("matches"));
  };

  // Automatically refetch tournament structure when tab changes
  useEffect(() => {
    if (activeTab) {
      refetch();
    }
  }, [activeTab, refetch]);

  // if (!isAdmin) {
  //   return (
  //     <Card>
  //       <Alert
  //         message="Access Restricted"
  //         description="Manual fixture management is only available to administrators."
  //         type="warning"
  //         showIcon
  //       />
  //     </Card>
  //   );
  // }

  // Check if teams are added - disable fixtures tab if no teams
  const hasTeams = teams && teams.length > 0;

  const tabItems = [
    {
      key: "overview",
      label: (
        <span>
          <BarChartOutlined />
          Overview
        </span>
      ),
      children: (
        <OverviewTab
          tournamentId={tournamentId}
          tournamentStructure={tournamentStructure}
          isLoading={isLoading}
          onRefresh={refetch}
          isActive={activeTab === "overview"}
        />
      ),
    },
    // {
    //   key: "statistics",
    //   label: (
    //     <span>
    //       <TrophyOutlined />
    //       Statistics
    //     </span>
    //   ),
    //   children: (
    //     <StatisticsTab
    //       tournamentId={tournamentId}
    //       isActive={activeTab === "statistics"}
    //     />
    //   ),
    // },
    {
      key: "tournament",
      label: (
        <span>
          <NodeIndexOutlined />
          Tournament
        </span>
      ),
      children: (
        <InteractiveTournamentTab
          tournamentId={tournamentId}
          teams={teams}
          tournamentStructure={tournamentStructure}
          isLoading={isLoading}
          onRefresh={refetch}
          isActive={activeTab === "tournament"}
        />
      ),
    },
    {
      key: "matches",
      label: (
        <span>
          <UnorderedListOutlined />
          Matches
        </span>
      ),
      disabled: !hasTeams,
      children: (
        <MatchesTab
          tournamentId={tournamentId}
          tournamentStructure={tournamentStructure}
          isLoading={isLoading}
          onRefresh={refetch}
          isActive={activeTab === "matches"}
        />
      ),
    },
  ];

  // Prevent switching to disabled matches tab
  const handleTabChange = (key: string) => {
    if (key === "matches" && !hasTeams) {
      return; // Don't allow switching to matches tab if no teams
    }
    dispatch(setActiveTab(key));
  };

  return (
    <Spin spinning={isLoading}>
      {offerWeeklySetup && (
        <WeeklySetupCard
          tournamentId={tournamentId}
          teams={teams}
          onDone={onWeeklySetupDone}
          onClose={() => setBuildingManually(true)}
        />
      )}
      {weeklySetupPossible && buildingManually && (
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "4px 12px", marginBottom: 4 }}>
          <Typography.Text type="secondary" style={{ fontSize: 13 }}>
            <CalendarOutlined /> Playing a weekly session?
          </Typography.Text>
          <Button
            type="link"
            size="small"
            icon={<ThunderboltOutlined />}
            style={{ paddingInline: 0 }}
            onClick={() => setBuildingManually(false)}
          >
            Set up matches in one step
          </Button>
        </div>
      )}
      {weeklySetup && weeklyRedoOpen && (
        <WeeklySetupCard
          tournamentId={tournamentId}
          teams={teams}
          existing={weeklySetup}
          onDone={onWeeklySetupDone}
          onClose={() => setWeeklyRedoOpen(false)}
        />
      )}
      {weeklySession && !weeklyRedoOpen && (
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "4px 16px", marginBottom: 4 }}>
          <Typography.Text type="secondary" style={{ fontSize: 13 }}>
            <CalendarOutlined /> Weekly session · {weeklySession.matchCount}{" "}
            {weeklySession.matchCount === 1 ? "match" : "matches"} ·{" "}
            {weeklySession.completedCount > 0 ? `${weeklySession.completedCount} played` : "none played yet"}
          </Typography.Text>
          <ScheduleExport tournamentId={tournamentId} teams={teams} />
          {canManage && !concluded && (
            <Button
              type="link"
              size="small"
              icon={<PlusOutlined />}
              style={{ paddingInline: 0 }}
              onClick={() => setAddMatchOpen(true)}
            >
              Add match
            </Button>
          )}
          {weeklySetup && (
            <Button type="link" size="small" style={{ paddingInline: 0 }} onClick={() => setWeeklyRedoOpen(true)}>
              Change the setup
            </Button>
          )}
        </div>
      )}
      {weeklySession && canManage && (
        <AddWeeklyMatchModal
          tournamentId={tournamentId}
          teams={weeklySession.teams}
          open={addMatchOpen}
          onClose={() => setAddMatchOpen(false)}
        />
      )}
      {/* With nothing built yet the tabs are all empty; the card is the one thing to do. Choosing
          to build rounds manually brings them back, and the bar above switches back to the card. */}
      {!offerWeeklySetup && (
        <Tabs
          activeKey={activeTab}
          onChange={handleTabChange}
          items={tabItems}
          size="large"
          style={{ minHeight: "calc(100vh - 250px)" }}
        />
      )}
    </Spin>
  );
}
