import React from "react";
import { DragDropContext, DropResult } from "react-beautiful-dnd";
import { Modal, message } from "antd";
import { TeamOutlined } from "@ant-design/icons";
import { hasPassed } from "../../utils/matchTime";
import TeamCard from "./Atoms/TeamCard";
import TeamSheetExport from "./Atoms/TeamSheetExport";
import PlayerBench, { BENCH_ID, BenchPlayer } from "./Atoms/PlayerBench";
import { Player, Team } from "./tournamentTypes";

type AddPlayerToTeam = (
    playingPosition: string,
    teamId: number,
    playerId: number,
    id?: number,
    isCaptain?: boolean,
    teamPlayerRole?: string,
    jerseyNumber?: number,
    previousTeamId?: number
) => void;

interface TeamBuildingBoardProps {
    teams: Team[];
    /** Confirmed players not yet in a squad. */
    players: BenchPlayer[];
    canManage: boolean;
    tournament: { name: string; date?: string; venueName?: string; teamSize?: number };
    handleAddPlayerToTeam: AddPlayerToTeam;
    handleRemovePlayer: (teamId: number, playerId: number) => void | Promise<void>;
    handleRenameTeam: (teamId: number, newName: string) => void;
    handleUploadTeamLogo: (teamId: number, file: File) => void;
    handleRemoveTeam: (teamId: number, teamName: string) => void;
    /** With no squads yet, what a coordinator starts from: the button that adds one. */
    createTeam?: React.ReactNode;
    /** SUPERADMIN: may still take a player off a squad once the day has been played. */
    canChangePlayedDay?: boolean;
}

const PLAYED_DAY_NOTE = "This day has been played. Only a superadmin can take a player off its squads.";

/**
 * The Team Building tab: the squads, and beside them the confirmed players still to place. A player
 * goes into a squad by drag or by the + beside their name, moves between squads the same two ways
 * (or "Move to" in their menu), and leaves one when dragged back or removed. For whoever is placing
 * them, the players still to place come first, over the squads; for anyone else, after.
 */
const TeamBuildingBoard: React.FC<TeamBuildingBoardProps> = ({
    teams,
    players,
    canManage,
    tournament,
    handleAddPlayerToTeam,
    handleRemovePlayer,
    handleRenameTeam,
    handleUploadTeamLogo,
    handleRemoveTeam,
    createTeam,
    canChangePlayedDay = false,
}) => {
    const [modal, modalHolder] = Modal.useModal();
    const hasTeams = teams.length > 0;
    const placed = teams.reduce((sum, t) => sum + t.players.length, 0);
    const confirmed = placed + players.length;

    const addToTeam = (playerId: number, teamId: number) => handleAddPlayerToTeam("UNASSIGNED", teamId, playerId);

    /** Into another squad as they are: keeper, captain, role and shirt number go with them. */
    const moveToTeam = (player: Player, fromTeamId: number, toTeamId: number) => {
        if (fromTeamId === toTeamId) return;
        if (player.id) {
            handleAddPlayerToTeam(
                player.playingPosition || "UNASSIGNED",
                toTeamId,
                player.playerId,
                player.id,
                player.isCaptain,
                player.teamPlayerRole,
                player.jerseyNumber,
                fromTeamId
            );
        } else {
            addToTeam(player.playerId, toTeamId);
        }
    };

    // Everyone on a squad takes part in its matches and earns their points, so once the day has
    // been played, taking a player off gives those points back: a superadmin's correction for
    // someone who never turned up, asked for twice. The server recalculates the matches.
    const dayPlayed = hasPassed(tournament.date);
    const mayRemove = !dayPlayed || canChangePlayedDay;

    const removePlayer = (teamId: number, playerId: number) => {
        if (!dayPlayed) {
            handleRemovePlayer(teamId, playerId);
            return;
        }
        if (!canChangePlayedDay) {
            message.warning(PLAYED_DAY_NOTE);
            return;
        }
        const team = teams.find((t) => t.teamId === teamId);
        const name = team?.players.find((p) => p.playerId === playerId)?.playerName ?? "this player";
        modal.confirm({
            title: `Take ${name} off ${team?.teamName ?? "the squad"}?`,
            content: (
                <>
                    <p>
                        This day has been played. {name} comes off the squad for all of its matches, and the points of
                        each completed match are worked out again without them.
                    </p>
                    <p>
                        A player with a goal, card or other event in those matches played, and stays: correct those
                        events first. Nobody can be added to a squad once the day has been played.
                    </p>
                </>
            ),
            okText: "Remove and recalculate",
            okButtonProps: { danger: true },
            cancelText: "Cancel",
            onOk: () => handleRemovePlayer(teamId, playerId),
        });
    };

    const onDragEnd = ({ source, destination, draggableId }: DropResult) => {
        if (!destination || destination.droppableId === source.droppableId) return;
        const toBench = destination.droppableId === BENCH_ID;

        if (source.droppableId === BENCH_ID) {
            // From the bench into a squad. The player may have left the bench since the drag began.
            const playerId = Number(draggableId);
            if (!toBench && players.some((p) => p.playerId === playerId)) {
                addToTeam(playerId, Number(destination.droppableId));
            }
            return;
        }

        // From a squad: "teamId-playerId".
        const [fromTeamId, playerId] = draggableId.split("-").map(Number);
        const player = teams.find((t) => t.teamId === fromTeamId)?.players.find((p) => p.playerId === playerId);
        if (!player) return;

        if (toBench) {
            removePlayer(fromTeamId, playerId);
        } else {
            moveToTeam(player, fromTeamId, Number(destination.droppableId));
        }
    };

    return (
        <div className="tb">
            {modalHolder}
            <DragDropContext onDragEnd={onDragEnd}>
                <div className={`tb-work${canManage && players.length > 0 ? " tb-work--placing" : ""}`}>
                    <section className="tb-squads" aria-label="Squads">
                        <div className="tb-squads__head">
                            <h2 className="st-section-title">
                                <TeamOutlined /> Squads
                                {hasTeams && <span className="st-count">{teams.length}</span>}
                            </h2>
                            {hasTeams && confirmed > 0 && (
                                <span
                                    className={`tb-placed${placed === confirmed ? " is-done" : ""}`}
                                    title="Confirmed players in a squad"
                                >
                                    <span className="tb-placed__bar" aria-hidden>
                                        <i style={{ width: `${(placed / confirmed) * 100}%` }} />
                                    </span>
                                    <span>
                                        <b>{placed}</b> of {confirmed} placed
                                    </span>
                                </span>
                            )}
                            {hasTeams && (
                                <TeamSheetExport
                                    teams={teams}
                                    tournamentName={tournament.name}
                                    tournamentDate={tournament.date}
                                    venueName={tournament.venueName}
                                    teamSize={tournament.teamSize}
                                />
                            )}
                        </div>

                        {hasTeams ? (
                            <div className="tb-board">
                                {teams.map((team) => (
                                    <TeamCard
                                        key={team.teamId}
                                        isLoading={false}
                                        team={team}
                                        teams={teams}
                                        teamSize={tournament.teamSize}
                                        handleRemovePlayer={mayRemove ? removePlayer : undefined}
                                        handleRenameTeam={handleRenameTeam}
                                        handleUploadTeamLogo={handleUploadTeamLogo}
                                        handleRemoveTeam={handleRemoveTeam}
                                        handleAddPlayerToTeam={handleAddPlayerToTeam}
                                        onMovePlayer={(player, toTeamId) => moveToTeam(player, team.teamId, toTeamId)}
                                    />
                                ))}
                            </div>
                        ) : (
                            <div className="tb-empty">
                                <TeamOutlined className="tb-empty__icon" />
                                <div className="tb-empty__title">No squads yet</div>
                                <div className="tb-empty__text">
                                    {canManage
                                        ? "Add the squads first, then put the confirmed players in them."
                                        : "Squads will appear here once a coordinator sets them up."}
                                </div>
                                {canManage && createTeam}
                            </div>
                        )}
                    </section>

                    <PlayerBench
                        players={players}
                        teams={teams}
                        canManage={canManage}
                        teamSize={tournament.teamSize}
                        onAdd={addToTeam}
                    />
                </div>
            </DragDropContext>
        </div>
    );
};

export default TeamBuildingBoard;
