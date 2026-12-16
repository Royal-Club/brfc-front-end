import React, { useEffect, useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Tabs, Tooltip } from "antd";
import useTournamentTeams from "../../hooks/useTournamentTeams";
import "./tournament.css";
import CreateTeamComponent from "./Atoms/CreateTeamComponent";
import VotingLockControl from "./Atoms/VotingLockControl";
import TeamBuildingBoard from "./TeamBuildingBoard";
import GoalKeeperPriorityDrawer from "./Atoms/GoalKeeperPriorityDrawer";
import { useSelector, useDispatch } from "react-redux";
import { selectLoginInfo } from "../../state/slices/loginInfoSlice";
import { RootState } from "../../state/store";
import { setActiveMainTab } from "../../state/features/tournaments/tournamentUISlice";
import PickerWheelModal from "./Atoms/pickerWheel/PickerWheelModal";
import {
  ArrowLeftOutlined,
  BarChartOutlined,
  CalendarOutlined,
  CheckSquareOutlined,
  MessageOutlined,
  TeamOutlined,
  TrophyOutlined,
  UsergroupAddOutlined,
} from "@ant-design/icons";
import FixturesPanel from "./Fixtures/FixturesPanel";
import PrizesPanel from "./Prizes/PrizesPanel";
import StatsLeaderboardPanel from "./Statistics/StatsLeaderboardPanel";
import { useGetMyTeamChatRoomQuery } from "../../state/features/teamChat/teamChatSlice";
import { MatchdayHero } from "../CommonAtoms/MatchdayHero";
import SquadReadiness from "./Atoms/SquadReadiness";
import { canManageTeams, isSuperAdmin } from "../../utils/roleUtils";

/** A tab's name in full, and shorter where a phone has no room for all four. */
const TabLabel: React.FC<{ icon: React.ReactNode; full: string; short: string }> = ({ icon, full, short }) => (
  <span>
    {icon} <span className="st-tab__full">{full}</span>
    <span className="st-tab__short">{short}</span>
  </span>
);

function SingleTournament() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const tournamentId = Number(id);
  const dispatch = useDispatch();
  const loginInfo = useSelector(selectLoginInfo);
  const activeTab = useSelector((state: RootState) => state.tournamentUI.activeMainTab);
  const {
    teams,
    players,
    tournamentSummary,
    handleAddPlayerToTeam,
    handleRemovePlayer,
    handleRenameTeam,
    handleUploadTeamLogo,
    handleRemoveTeam,
    refetchTournament,
    refetchPlayer,
  } = useTournamentTeams(tournamentId);

  const tournament = tournamentSummary?.content?.[0];

  // The caller's own room for this tournament. The server resolves the team from the token, so an
  // admin who is also in a squad reaches their own room and nobody else's -- the admin role grants
  // no extra reach here. 204 when they are on no team, which RTK Query surfaces as null.
  const { data: teamChatRoom } = useGetMyTeamChatRoomQuery(tournamentId, {
    skip: !tournamentId,
  });

  // Check if teams are added - disable fixtures tab if no teams
  const hasTeams = Array.isArray(teams) && teams.length > 0;

  // Admins, super admins and coordinators run the squads.
  const isAdmin = canManageTeams(loginInfo.roles);

  // Everyone confirmed takes a turn scoring in the header's goal, as on the dashboard's matchday card.
  const kickers = useMemo(
    () => [...teams.flatMap((t) => t.players), ...players].map((p) => ({ id: p.playerId, name: p.playerName })),
    [teams, players]
  );

  const handleTabChange = (key: string) => {
    // Prevent switching to fixtures tab if no teams are added
    if (key === "fixtures" && !hasTeams) {
      return;
    }
    dispatch(setActiveMainTab(key));
  };

  useEffect(() => {
    refetchTournament();
    refetchPlayer();
  }, []);

  return (
    <div className="SingleTournament-container st-page">
      {/* The matchday's own card, as on the dashboard and the RSVP page: when and where, the
          countdown to kick-off, how ready the squads are, and the tools to get them there. */}
      <MatchdayHero
        tournamentDate={tournament?.tournamentDate}
        title={tournament?.name || tournament?.tournamentName || "Loading…"}
        venue={tournament?.venueName}
        status={tournament?.tournamentStatus?.toUpperCase()}
        upcomingLabel="Upcoming"
        flags={
          tournament?.teamSize ? (
            <span className="mdc-flag">
              <TeamOutlined /> {tournament.teamSize}-a-side
            </span>
          ) : undefined
        }
        kickers={kickers}
        singleColumn
        nav={
          <>
            <button type="button" className="mdc-nav__link mdc-nav__link--back" onClick={() => navigate("/tournaments")}>
              <ArrowLeftOutlined />
              <span className="mdc-nav__text">All tournaments</span>
            </button>
            <span className="mdc-nav__group">
              <button
                type="button"
                className="mdc-nav__link"
                onClick={() => navigate(`/tournaments/join-tournament/${tournamentId}`)}
              >
                <CheckSquareOutlined />
                <span className="mdc-nav__text">
                  <span className="mdc-nav__full">RSVP &amp; participants</span>
                  <span className="mdc-nav__short">RSVP</span>
                </span>
              </button>
              {/* Not admin-gated: everyone in an open room gets in, and admins reach this page as
                  players too rather than detouring via the join page. Hidden until the line-up is
                  published, so it never advertises a room that does not exist yet. */}
              {teamChatRoom?.open && (
                <button
                  type="button"
                  className="mdc-nav__link"
                  onClick={() => navigate(`/tournaments/team-chat/${tournamentId}`)}
                >
                  <MessageOutlined />
                  <span className="mdc-nav__text">Team chat</span>
                </button>
              )}
            </span>
          </>
        }
      >
        <div className="st-console">
          <div className="st-console__in">
            <SquadReadiness teams={teams} available={players.length} />
            <div className="st-tools" role="toolbar" aria-label="Matchday tools">
              <GoalKeeperPriorityDrawer tournamentId={tournamentId} />
              {isAdmin && <PickerWheelModal teams={teams} />}
              {isAdmin && <VotingLockControl tournamentId={tournamentId} onChanged={refetchTournament} />}
              {isAdmin && (
                <CreateTeamComponent
                  tournamentId={tournamentId}
                  existingTeams={teams.map((team) => team.teamName)}
                  refetchSummary={refetchTournament}
                />
              )}
            </div>
          </div>
        </div>
      </MatchdayHero>

      <Tabs
        activeKey={activeTab}
        onChange={handleTabChange}
        size="large"
        className="st-tabs"
        items={[
          {
            key: "team-building",
            label: <TabLabel icon={<UsergroupAddOutlined />} full="Team Building" short="Squads" />,
            children: (
              <TeamBuildingBoard
                teams={teams}
                players={players}
                canManage={isAdmin}
                tournament={{
                  name: tournament?.name || tournament?.tournamentName || "Tournament",
                  date: tournament?.tournamentDate,
                  venueName: tournament?.venueName,
                  teamSize: tournament?.teamSize,
                }}
                handleAddPlayerToTeam={handleAddPlayerToTeam}
                handleRemovePlayer={handleRemovePlayer}
                handleRenameTeam={handleRenameTeam}
                handleUploadTeamLogo={handleUploadTeamLogo}
                handleRemoveTeam={handleRemoveTeam}
                canChangePlayedDay={isSuperAdmin(loginInfo.roles)}
                createTeam={
                  <CreateTeamComponent tournamentId={tournamentId} existingTeams={[]} refetchSummary={refetchTournament} />
                }
              />
            ),
          },
          {
            key: "fixtures",
            label: (
              <Tooltip title={!hasTeams ? "Please add teams in Team Building tab first" : ""}>
                <span>
                  <CalendarOutlined /> Fixtures
                </span>
              </Tooltip>
            ),
            disabled: !hasTeams,
            children: <FixturesPanel tournamentId={tournamentId} teams={teams} />,
          },
          {
            key: "prizes",
            label: <TabLabel icon={<TrophyOutlined />} full="Prizes & Awards" short="Prizes" />,
            children: <PrizesPanel tournamentId={tournamentId} />,
          },
          {
            key: "stats-leaderboard",
            label: <TabLabel icon={<BarChartOutlined />} full="Stats & Leaderboard" short="Stats" />,
            children: (
              <StatsLeaderboardPanel
                tournamentId={tournamentId}
                isActive={activeTab === "stats-leaderboard"}
              />
            ),
          },
        ]}
      />
    </div>
  );
}

export default SingleTournament;
