import React, { useState } from "react";
import {
    Avatar,
    Button,
    Dropdown,
    Modal,
    Skeleton,
    Tooltip,
} from "antd";
import type { MenuProps } from "antd";
import { Droppable, Draggable } from "react-beautiful-dnd";
import PlayerCard from "./PlayerCard";
import EditPlayerDetailsModal from "./EditPlayerDetailsModal";
import { Team, Player } from "../tournamentTypes";
import {
    CrownOutlined,
    DeleteOutlined,
    LayoutOutlined,
    MoreOutlined,
    TeamOutlined,
    UploadOutlined,
    UserAddOutlined,
} from "@ant-design/icons";
import TeamFormationPanel from "../Formation/TeamFormationPanel";
import DoubleClickTextInputField from "../../CommonAtoms/DoubleClickTextInputField";
import { useSelector } from "react-redux";
import { selectLoginInfo } from "../../../state/slices/loginInfoSlice";
import { canManageTeams } from "../../../utils/roleUtils";
import { API_URL } from "../../../settings";

/** Kit colours handed out by team id, so a squad keeps its colour wherever it appears. */
const TEAM_COLORS = ["#C6A15B", "#4C8DFF", "#2E9E5B", "#E5484D", "#8E6CEF", "#14B8A6", "#F59E0B", "#EC4899"];
export const teamColor = (teamId: number) => TEAM_COLORS[Math.abs(teamId) % TEAM_COLORS.length];

interface TeamCardProps {
    team: Team;
    isLoading: boolean;
    handleRemovePlayer: (teamId: number, playerId: number) => void;
    handleRenameTeam: (teamId: number, newName: string) => void;
    handleUploadTeamLogo: (teamId: number, file: File) => void;
    handleRemoveTeam: (teamId: number, teamName: string) => void;
    handleAddPlayerToTeam: (
        playingPosition: string,
        teamId: number,
        playerId: number,
        id?: number,
        isCaptain?: boolean,
        teamPlayerRole?: string,
        jerseyNumber?: number
    ) => void;
}

const TeamCard: React.FC<TeamCardProps> = ({
    team,
    isLoading,
    handleRemovePlayer,
    handleRenameTeam,
    handleUploadTeamLogo,
    handleRemoveTeam,
    handleAddPlayerToTeam,
}) => {
    const loginInfo = useSelector(selectLoginInfo);
    const [modal, modalContextHolder] = Modal.useModal();

    const canManage = canManageTeams(loginInfo.roles);

    const [editModalVisible, setEditModalVisible] = useState(false);
    const [formationModalVisible, setFormationModalVisible] = useState(false);
    const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);

    const color = teamColor(team.teamId);
    const logoInputId = `team-logo-input-${team.teamId}`;
    const logoSrc = team.logoUrl
        ? team.logoUrl.startsWith("http")
            ? team.logoUrl
            : `${API_URL}${team.logoUrl}`
        : undefined;

    const keeper = team.players.find((p) => p.playingPosition === "GOALKEEPER");
    const captain = team.players.find((p) => p.isCaptain);

    const handleRenameTeamClick = (newName: string) => {
        handleRenameTeam(team.teamId, newName);
    };

    const teamMenu: MenuProps = {
        items: [
            { key: "logo", icon: <UploadOutlined />, label: "Upload logo" },
            { type: "divider" },
            { key: "remove", icon: <DeleteOutlined />, label: "Remove team", danger: true },
        ],
        onClick: ({ key, domEvent }) => {
            domEvent.stopPropagation();
            if (key === "logo") {
                (document.getElementById(logoInputId) as HTMLInputElement | null)?.click();
            } else if (key === "remove") {
                modal.confirm({
                    title: `Remove ${team.teamName}?`,
                    content: "Its players go back to the available pool.",
                    okText: "Remove team",
                    okButtonProps: { danger: true },
                    cancelText: "Cancel",
                    onOk: () => handleRemoveTeam(team.teamId, team.teamName),
                });
            }
        },
    };

    return (
        <div
            className="tb-team"
            style={{ ["--team-color" as any]: color }}
        >
            {modalContextHolder}
            <div className="tb-team__stripe" />

            <div className="tb-team__head">
                {/* An uploaded crest only; the stripe above already carries the team colour. */}
                {logoSrc && (
                    <Avatar
                        src={logoSrc}
                        size={32}
                        shape="square"
                        alt=""
                        style={{ borderRadius: 8, flexShrink: 0, border: `1px solid ${color}66` }}
                    />
                )}

                <div className="tb-team__title">
                    <div className="tb-team__name">
                        <DoubleClickTextInputField
                            initialName={team.teamName}
                            onNameChange={handleRenameTeamClick}
                            isDiabled={!canManage}
                        />
                    </div>
                    <div className="tb-team__sub">
                        <Tooltip title={`${team.players.length} ${team.players.length === 1 ? "player" : "players"}`}>
                            <span className="tb-team__count">
                                <TeamOutlined />
                                <b>{team.players.length}</b>
                            </span>
                        </Tooltip>
                        <Tooltip title={keeper ? `Keeper: ${keeper.playerName}` : "No goalkeeper picked yet"}>
                            <span className={`tb-team__flag${keeper ? " is-set" : ""}`}>
                                {keeper && <img src={require("./../../../assets/red-gloves.png")} alt="" />}
                                {keeper ? "GK" : "No GK"}
                            </span>
                        </Tooltip>
                        <Tooltip title={captain ? `Captain: ${captain.playerName}` : "No captain picked yet"}>
                            <span className={`tb-team__flag${captain ? " is-set" : ""}`}>
                                <CrownOutlined />
                                {captain ? "C" : "No C"}
                            </span>
                        </Tooltip>
                    </div>
                </div>

                <div className="tb-team__tools">
                    {/* Open to everyone — captains edit, the rest read. */}
                    <Tooltip title="Line-up">
                        <Button
                            type="text"
                            size="small"
                            aria-label="Line-up"
                            onClick={() => setFormationModalVisible(true)}
                            icon={<LayoutOutlined />}
                        />
                    </Tooltip>
                    {canManage && (
                        <>
                            <Dropdown menu={teamMenu} trigger={["click"]} placement="bottomRight">
                                <Button type="text" size="small" aria-label="Team options" icon={<MoreOutlined />} />
                            </Dropdown>
                            <input
                                id={logoInputId}
                                type="file"
                                accept="image/*"
                                style={{ display: "none" }}
                                onChange={(event) => {
                                    const file = event.target.files?.[0];
                                    if (file) {
                                        handleUploadTeamLogo(team.teamId, file);
                                    }
                                    event.target.value = "";
                                }}
                            />
                        </>
                    )}
                </div>
            </div>

            <Droppable droppableId={team.teamId.toString()} isDropDisabled={!canManage}>
                {(provided, snapshot) => (
                    <div
                        ref={provided.innerRef}
                        {...provided.droppableProps}
                        className={`tb-team__list noscrollbar${snapshot.isDraggingOver ? " is-over" : ""}`}
                    >
                        {isLoading ? (
                            <Skeleton active paragraph={{ rows: team.players.length }} />
                        ) : (
                            <>
                                {team.players.map((player, index) => (
                                    <Draggable
                                        key={`${team.teamId}-${player.playerId}`}
                                        draggableId={`${team.teamId}-${player.playerId}`}
                                        index={index}
                                    >
                                        {(provided, dragSnapshot) => (
                                            <div
                                                ref={provided.innerRef}
                                                {...provided.draggableProps}
                                                {...provided.dragHandleProps}
                                                className={`tb-player${dragSnapshot.isDragging ? " is-dragging" : ""}`}
                                                style={{
                                                    ...(dragSnapshot.isDragging ? { borderColor: color } : null),
                                                    ...provided.draggableProps.style,
                                                }}
                                            >
                                                <PlayerCard
                                                    showOptions
                                                    accentColor={color}
                                                    player={player}
                                                    handleRemovePlayer={() => handleRemovePlayer(team.teamId, player.playerId)}
                                                    handleAddPosition={() => {
                                                        handleAddPlayerToTeam(
                                                            "GOALKEEPER",
                                                            team.teamId,
                                                            player.playerId,
                                                            player.id,
                                                            player.isCaptain,
                                                            player.teamPlayerRole,
                                                            player.jerseyNumber
                                                        );
                                                    }}
                                                    handleRemovePosition={() => {
                                                        handleAddPlayerToTeam(
                                                            "UNASSIGNED",
                                                            team.teamId,
                                                            player.playerId,
                                                            player.id,
                                                            player.isCaptain,
                                                            player.teamPlayerRole,
                                                            player.jerseyNumber
                                                        );
                                                    }}
                                                    handleToggleCaptain={() => {
                                                        handleAddPlayerToTeam(
                                                            player.playingPosition || "UNASSIGNED",
                                                            team.teamId,
                                                            player.playerId,
                                                            player.id,
                                                            !player.isCaptain,
                                                            !player.isCaptain ? "CAPTAIN" : "PLAYER",
                                                            player.jerseyNumber
                                                        );
                                                    }}
                                                    handleEditDetails={() => {
                                                        setSelectedPlayer(player);
                                                        setEditModalVisible(true);
                                                    }}
                                                />
                                            </div>
                                        )}
                                    </Draggable>
                                ))}
                                {provided.placeholder}
                                {team.players.length === 0 && !snapshot.isDraggingOver && (
                                    <div className="tb-team__empty">
                                        <UserAddOutlined />
                                        {canManage ? "Drag players here" : "No players yet"}
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                )}
            </Droppable>
            <EditPlayerDetailsModal
                visible={editModalVisible}
                player={selectedPlayer}
                onClose={() => {
                    setEditModalVisible(false);
                    setSelectedPlayer(null);
                }}
                onSave={(
                    playerId,
                    teamId,
                    playingPosition,
                    id,
                    isCaptain,
                    teamPlayerRole,
                    jerseyNumber
                ) => {
                    handleAddPlayerToTeam(
                        playingPosition,
                        teamId,
                        playerId,
                        id,
                        isCaptain,
                        teamPlayerRole,
                        jerseyNumber
                    );
                }}
            />
            <Modal
                open={formationModalVisible}
                onCancel={() => setFormationModalVisible(false)}
                footer={null}
                width={720}
                destroyOnClose
                title={`${team.teamName} — line-up`}
            >
                {/* Mounted only while open so the pitch measures a laid-out box. */}
                {formationModalVisible && <TeamFormationPanel teamId={team.teamId} />}
            </Modal>
        </div>
    );
};

export default TeamCard;
