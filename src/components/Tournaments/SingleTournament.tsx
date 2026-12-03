import React, { useEffect, useMemo, useState } from "react";
import {
  DragDropContext,
  Draggable,
  Droppable,
  DropResult,
} from "react-beautiful-dnd";
import { useNavigate, useParams } from "react-router-dom";
import { Button, Input, Tabs, Tooltip, theme } from "antd";
import useTournamentTeams from "../../hooks/useTournamentTeams";
import "./tournament.css";
import CreateTeamComponent from "./Atoms/CreateTeamComponent";
import VotingLockControl from "./Atoms/VotingLockControl";
import PlayerCard from "./Atoms/PlayerCard";
import TeamCard from "./Atoms/TeamCard";
import GoalKeeperDrawer from "./Atoms/GoalKeeperDrawer";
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
  EnvironmentOutlined,
  FileExcelOutlined,
  MessageOutlined,
  SafetyOutlined,
  SearchOutlined,
  TeamOutlined,
  TrophyOutlined,
  UsergroupAddOutlined,
} from "@ant-design/icons";
import { exportToExcel } from "../../utils/utils";
import FixturesPanel from "./Fixtures/FixturesPanel";
import PrizesPanel from "./Prizes/PrizesPanel";
import StatsLeaderboardPanel from "./Statistics/StatsLeaderboardPanel";
import { useGetMyTeamChatRoomQuery } from "../../state/features/teamChat/teamChatSlice";
import { LiveCountdown, StatusPill } from "../CommonAtoms/ClubUI";
import TournamentHero, { ArmbandIcon, GlovesIcon, LayersIcon, TournamentHeroStat } from "./Atoms/TournamentHero";
import { formatMatchDate, serverTime } from "../../utils/matchTime";

function SingleTournament() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const tournamentId = Number(id);
  const dispatch = useDispatch();
  const loginInfo = useSelector(selectLoginInfo);
  const activeTab = useSelector((state: RootState) => state.tournamentUI.activeMainTab);
  const { token } = theme.useToken();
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

  // Player search state
  const [playerSearch, setPlayerSearch] = useState("");

  // Check if teams are added - disable fixtures tab if no teams
  const hasTeams = Array.isArray(teams) && teams.length > 0;

  // Check if user is admin
  const isAdmin = loginInfo.roles.includes("ADMIN") || loginInfo.roles.includes("SUPERADMIN") || loginInfo.roles.includes("COORDINATOR");

  // Filter players based on search query
  const filteredPlayers = players.filter((player) =>
    player.playerName.toLowerCase().includes(playerSearch.toLowerCase())
  );

  const squadStats = useMemo(() => {
    const assigned = teams.reduce((sum, t) => sum + t.players.length, 0);
    const withKeeper = teams.filter((t) => t.players.some((p) => p.playingPosition === "GOALKEEPER")).length;
    const withCaptain = teams.filter((t) => t.players.some((p) => p.isCaptain)).length;
    return { assigned, withKeeper, withCaptain };
  }, [teams]);

  const kickoffAt = serverTime(tournament?.tournamentDate);
  const status = (tournament?.tournamentStatus || "").toUpperCase();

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

  const onDragEnd = (result: DropResult) => {
    const { source, destination, draggableId } = result;

    if (!destination) return;

    const destinationTeamId = destination.droppableId;

    // If dropped in same location, do nothing
    if (destinationTeamId === source.droppableId) {
      return;
    }

    // Check if dragging from unassigned players pool or from a team
    if (source.droppableId === "players") {
      // Dragging from unassigned players to a team
      const draggedPlayerId = Number(draggableId);

      // Validate that the player still exists in the unassigned pool
      const playerExists = players.some(p => p.playerId === draggedPlayerId);
      if (!playerExists) {
        console.warn(`Player ${draggedPlayerId} no longer exists in unassigned pool`);
        return;
      }

      if (destinationTeamId !== "players") {
        // Add player to team with default values
        handleAddPlayerToTeam(
          "UNASSIGNED",
          Number(destinationTeamId),
          draggedPlayerId
        );
      }
    } else {
      // Dragging from a team
      // draggableId format: "teamId-playerId"
      const dragId = draggableId.split("-");
      if (dragId.length !== 2) {
        console.warn(`Invalid draggableId format: ${draggableId}`);
        return;
      }

      const sourceTeamId = Number(dragId[0]);
      const draggedPlayerId = Number(dragId[1]);

      // Validate that the player still exists in the source team
      const sourceTeam = teams.find(t => t.teamId === sourceTeamId);
      const player = sourceTeam?.players.find(p => p.playerId === draggedPlayerId);

      if (!player) {
        console.warn(`Player ${draggedPlayerId} no longer exists in team ${sourceTeamId}`);
        return;
      }

      if (destinationTeamId === "players") {
        // Dragging back to unassigned players pool
        handleRemovePlayer(sourceTeamId, draggedPlayerId);
      } else {
        // Moving between teams
        if (player.id) {
          // Player has existing team assignment, preserve their details
          handleAddPlayerToTeam(
            player.playingPosition || "UNASSIGNED",
            Number(destinationTeamId),
            draggedPlayerId,
            player.id,
            player.isCaptain,
            player.teamPlayerRole,
            player.jerseyNumber,
            sourceTeamId
          );
        } else {
          // Fallback for new player assignment (shouldn't normally happen)
          handleAddPlayerToTeam("UNASSIGNED", Number(destinationTeamId), draggedPlayerId);
        }
      }
    }
  };

  // Function to handle export of teams data
  const handleExportTeams = () => {
    const maxPlayersCount = Math.max(...teams.map((team) => team.players.length));
    const dataToExport = Array.from({ length: maxPlayersCount }, (_, index) => {
      const row: { [key: string]: string } = {};
      teams.forEach((team) => {
        row[team.teamName] = team.players[index]?.playerName || "";
      });
      return row;
    });

    exportToExcel(dataToExport, `Tournament_Teams_${tournamentId}`);
  };

  const meta = [
    ...(tournament?.tournamentDate
      ? [{ icon: <CalendarOutlined />, text: formatMatchDate(tournament.tournamentDate) }]
      : []),
    ...(tournament?.venueName ? [{ icon: <EnvironmentOutlined />, text: tournament.venueName }] : []),
    ...(tournament?.teamSize ? [{ icon: <TeamOutlined />, text: `${tournament.teamSize}-a-side` }] : []),
  ];

  const showCountdown = status === "UPCOMING" && Number.isFinite(kickoffAt) && kickoffAt > Date.now();

  // A "set" count turns green once every team has one, and keeps its own colour until then.
  const setColor = (done: number, color: string) => (hasTeams && done === teams.length ? "#43C46F" : color);
  const heroStats: TournamentHeroStat[] = [
    { key: "teams", label: "Teams", value: teams.length, icon: <TeamOutlined />, color: "#5B9BFF" },
    { key: "squads", label: "In squads", value: squadStats.assigned, icon: <LayersIcon />, color: "#43C46F" },
    {
      key: "available",
      label: "Available",
      value: players.length,
      icon: <UsergroupAddOutlined />,
      color: "#F5A54A",
      title: "Confirmed players not yet in a team",
    },
    ...(hasTeams
      ? [
          {
            key: "keepers",
            label: "Keepers set",
            value: `${squadStats.withKeeper}/${teams.length}`,
            icon: <GlovesIcon />,
            color: "#FF6B6B",
            valueColor: setColor(squadStats.withKeeper, "#FF6B6B"),
            title: "Teams with a goalkeeper picked",
          },
          {
            key: "captains",
            label: "Captains set",
            value: `${squadStats.withCaptain}/${teams.length}`,
            icon: <ArmbandIcon />,
            color: "#F5A54A",
            valueColor: setColor(squadStats.withCaptain, "#F5A54A"),
            title: "Teams with a captain picked",
          },
        ]
      : []),
  ];

  return (
    <div className="SingleTournament-container st-page">
      <TournamentHero
        icon={<TrophyOutlined />}
        title={tournament?.name || tournament?.tournamentName || "Loading…"}
        titleExtra={tournament?.tournamentStatus ? <StatusPill status={tournament.tournamentStatus} /> : undefined}
        meta={meta}
        aside={
          showCountdown ? (
            <>
              <span className="club-hero__aside-label">Kick-off in</span>
              <LiveCountdown compact target={kickoffAt} />
            </>
          ) : undefined
        }
        stats={heroStats}
        toolbar={
          <>
            <Button
              className="tbh-back"
              aria-label="All tournaments"
              icon={<ArrowLeftOutlined />}
              onClick={() => navigate("/tournaments")}
            >
              All tournaments
            </Button>
            <Button icon={<CheckSquareOutlined />} onClick={() => navigate(`/tournaments/join-tournament/${tournamentId}`)}>
              RSVP &amp; participants
            </Button>
            {/* Not admin-gated: everyone in an open room gets in, and admins reach this page as
                players too rather than detouring via the join page. Hidden until the line-up is
                published, so it never advertises a room that does not exist yet. */}
            {teamChatRoom?.open && (
              <Button
                icon={<MessageOutlined />}
                onClick={() => navigate(`/tournaments/team-chat/${tournamentId}`)}
              >
                Team Chat
              </Button>
            )}
          </>
        }
        actions={
          <>
            <GoalKeeperDrawer tournamentId={tournamentId} triggerIcon={<SafetyOutlined />} />
            <GoalKeeperPriorityDrawer tournamentId={tournamentId} />
            {isAdmin && <PickerWheelModal teams={teams} />}
            <Tooltip title={hasTeams ? "Download squads as a spreadsheet" : "Add a team first"}>
              <Button icon={<FileExcelOutlined />} onClick={handleExportTeams} disabled={!hasTeams}>
                Export
              </Button>
            </Tooltip>
            {isAdmin && (
              <VotingLockControl
                tournamentId={tournamentId}
                onChanged={refetchTournament}
              />
            )}
            {isAdmin && (
              <CreateTeamComponent
                tournamentId={tournamentId}
                existingTeams={teams.map((team) => team.teamName)}
                refetchSummary={refetchTournament}
              />
            )}
          </>
        }
      />

      <Tabs
        activeKey={activeTab}
        onChange={handleTabChange}
        size="large"
        className="st-tabs"
        items={[
          {
            key: "team-building",
            label: (
              <span>
                <UsergroupAddOutlined /> Team Building
              </span>
            ),
            children: (
              <div className="team-container">
                <DragDropContext onDragEnd={onDragEnd}>
                  <div className="st-section-head">
                    <div className="st-section-title">
                      <TeamOutlined /> Squads
                      {hasTeams && <span className="st-count">{teams.length}</span>}
                    </div>
                  </div>

                  {teams.length > 0 ? (
                    <div className="tb-board">
                      {teams.map((team) => (
                        <TeamCard
                          isLoading={false}
                          key={team.teamId}
                          team={team}
                          handleRemovePlayer={handleRemovePlayer}
                          handleRenameTeam={handleRenameTeam}
                          handleUploadTeamLogo={handleUploadTeamLogo}
                          handleRemoveTeam={handleRemoveTeam}
                          handleAddPlayerToTeam={handleAddPlayerToTeam}
                        />
                      ))}
                    </div>
                  ) : (
                    <div
                      className="st-empty"
                      style={{ borderColor: token.colorBorder, color: token.colorTextSecondary }}
                    >
                      <TeamOutlined style={{ fontSize: 36, color: "#C6A15B" }} />
                      <div style={{ fontWeight: 700, fontSize: 15, color: token.colorText }}>No teams yet</div>
                      <div style={{ maxWidth: 420 }}>
                        {isAdmin
                          ? "Create the squads first, then drag confirmed players into them."
                          : "Teams will appear here once a coordinator sets them up."}
                      </div>
                      {isAdmin && (
                        <CreateTeamComponent
                          tournamentId={tournamentId}
                          existingTeams={[]}
                          refetchSummary={refetchTournament}
                        />
                      )}
                    </div>
                  )}

                  {/* Available player pool */}
                  <div className="tb-pool">
                    <div className="tb-pool__head">
                      <div className="tb-pool__title">
                        <UsergroupAddOutlined /> Available players
                        <span className="tb-pool__count">{filteredPlayers.length}</span>
                        {isAdmin && players.length > 0 && (
                          <span className="tb-pool__hint">Drag onto a squad to add</span>
                        )}
                      </div>
                      <Input
                        placeholder="Search players..."
                        prefix={<SearchOutlined />}
                        value={playerSearch}
                        onChange={(e) => setPlayerSearch(e.target.value)}
                        allowClear
                        style={{ width: 250, maxWidth: "100%" }}
                      />
                    </div>
                    <Droppable droppableId="players">
                      {(provided, snapshot) => (
                        <div
                          ref={provided.innerRef}
                          {...provided.droppableProps}
                          className={`tb-pool__grid team-player-container${snapshot.isDraggingOver ? " is-over" : ""}`}
                        >
                          {filteredPlayers.length > 0 ? (
                            filteredPlayers.map((player, index) => (
                              <Draggable
                                key={player.playerId.toString()}
                                draggableId={player.playerId.toString()}
                                index={index}
                              >
                                {(provided, dragSnapshot) => (
                                  <div
                                    ref={provided.innerRef}
                                    {...provided.draggableProps}
                                    {...provided.dragHandleProps}
                                    className={`tb-player${dragSnapshot.isDragging ? " is-dragging" : ""}`}
                                    style={{
                                      ...(dragSnapshot.isDragging ? { borderColor: "#C6A15B" } : null),
                                      ...provided.draggableProps.style,
                                    }}
                                  >
                                    <PlayerCard player={player} />
                                  </div>
                                )}
                              </Draggable>
                            ))
                          ) : (
                            <div className="tb-pool__empty">
                              {playerSearch
                                ? "No players match your search"
                                : hasTeams
                                  ? "Everyone who confirmed is already in a squad."
                                  : "No confirmed players yet."}
                            </div>
                          )}
                          {provided.placeholder}
                        </div>
                      )}
                    </Droppable>
                  </div>
                </DragDropContext>
              </div>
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
            label: (
              <span>
                <TrophyOutlined /> Prizes & Awards
              </span>
            ),
            children: <PrizesPanel tournamentId={tournamentId} />,
          },
          {
            key: "stats-leaderboard",
            label: (
              <span>
                <BarChartOutlined /> Stats & Leaderboard
              </span>
            ),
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
