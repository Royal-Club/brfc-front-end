import React from "react";
import { Avatar, Button, Dropdown, Tooltip } from "antd";
import type { MenuProps } from "antd";
import { Player } from "../tournamentTypes";
import { toAbsolutePlayerPhotoUrl } from "../../../utils/playerPhotoUtils";
import { initialsOf, matchPosition } from "../squadUtils";
import { positionCode, positionGroup, positionLabel } from "../../../utils/playerStatsUtils";
import {
    MoreOutlined,
    CrownOutlined,
    EditOutlined,
    MessageOutlined,
    UserDeleteOutlined,
    SafetyOutlined,
} from "@ant-design/icons";
import { TeamDot } from "./TeamPicker";

/** Pool players also carry their RSVP details. */
type CardPlayer = Player & { employeeId?: string; comments?: string };

interface PlayerCardProps {
    player: CardPlayer;
    handleRemovePlayer?: () => void;
    handleAddPosition?: () => void;
    handleRemovePosition?: () => void;
    handleEditDetails?: () => void;
    handleToggleCaptain?: () => void;
    showOptions?: boolean;
    /** The other squads the options offer to move the player to. */
    moveTargets?: { teamId: number; teamName: string }[];
    handleMove?: (teamId: number) => void;
    /** At the end of the row, e.g. the button that adds a pool player to a squad. */
    action?: React.ReactNode;
    /** Team kit colour for the photo ring and shirt; neutral gold when the player is unassigned. */
    accentColor?: string;
}

const PlayerCard: React.FC<PlayerCardProps> = ({
    player,
    handleRemovePlayer,
    handleAddPosition,
    handleRemovePosition,
    handleEditDetails,
    handleToggleCaptain,
    showOptions = false,
    moveTargets = [],
    handleMove,
    action,
    accentColor = "#C6A15B",
}) => {
    const isKeeper = player.playingPosition === "GOALKEEPER";
    const photoSrc = toAbsolutePlayerPhotoUrl(player.photoUrl);

    const menu: MenuProps = {
        items: [
            ...(handleEditDetails ? [{ key: "edit", icon: <EditOutlined />, label: "Edit details" }] : []),
            isKeeper
                ? { key: "gk-off", icon: <SafetyOutlined />, label: "Remove from goalkeeper" }
                : { key: "gk-on", icon: <SafetyOutlined />, label: "Make goalkeeper" },
            ...(handleToggleCaptain
                ? [{ key: "captain", icon: <CrownOutlined />, label: player.isCaptain ? "Remove captain" : "Make captain" }]
                : []),
            // Another squad in a tap, where dragging across the page is hard (a phone, say).
            ...(handleMove && moveTargets.length
                ? [
                      { type: "divider" as const },
                      {
                          key: "move",
                          type: "group" as const,
                          label: "Move to",
                          children: moveTargets.map((t) => ({
                              key: `move-${t.teamId}`,
                              icon: <TeamDot teamId={t.teamId} />,
                              label: t.teamName,
                          })),
                      },
                  ]
                : []),
            ...(handleRemovePlayer
                ? [
                      { type: "divider" as const },
                      { key: "remove", icon: <UserDeleteOutlined />, label: "Remove from team", danger: true },
                  ]
                : []),
        ],
        onClick: ({ key }) => {
            if (key.startsWith("move-")) handleMove?.(Number(key.slice("move-".length)));
            if (key === "edit") handleEditDetails?.();
            if (key === "gk-on") handleAddPosition?.();
            if (key === "gk-off") handleRemovePosition?.();
            if (key === "captain") handleToggleCaptain?.();
            if (key === "remove") handleRemovePlayer?.();
        },
    };

    const position = matchPosition(player);
    const code = positionCode(position);
    const posChip = code ? (
        <span className={`tb-pcard__pos tb-pcard__pos--${positionGroup(position).toLowerCase()}`}>{code}</span>
    ) : null;

    // Second line. Pool players: position code and ID (the pool is the only list that has IDs).
    // Squad players: code and full position name. The captain is marked on the photo instead.
    const meta = player.employeeId ? (
        <span className="tb-pcard__meta">
            {posChip && <Tooltip title={positionLabel(position)}>{posChip}</Tooltip>}
            <span className="tb-pcard__id">ID {player.employeeId}</span>
        </span>
    ) : (
        <span className="tb-pcard__meta">
            {posChip}
            <span className={`tb-pcard__pos-label${code ? "" : " is-empty"}`}>
                {code ? positionLabel(position) : "No position"}
            </span>
            {isKeeper && (
                <Tooltip title="In goal for this match">
                    <img className="tb-pcard__gloves" src={require("./../../../assets/red-gloves.png")} alt="In goal" />
                </Tooltip>
            )}
        </span>
    );

    const body = (
        <div className="tb-pcard" style={{ "--c": accentColor } as React.CSSProperties}>
            {/* A plain avatar, not the click-to-enlarge one: the whole row is the drag handle, and
                the grab cursor says so without a grip icon taking up room. */}
            <span className="tb-pcard__face">
                <Avatar className="tb-pcard__avatar" size={34} src={photoSrc} alt="" draggable={false}>
                    {initialsOf(player.playerName)}
                </Avatar>
                {/* Armband on the photo, as on a broadcast line-up. */}
                {player.isCaptain && (
                    <Tooltip title="Captain">
                        <span className="tb-pcard__armband" aria-label="Captain">
                            C
                        </span>
                    </Tooltip>
                )}
            </span>
            <div className="tb-pcard__text">
                <span className="tb-pcard__name" title={player.playerName}>
                    {player.playerName || "processing..."}
                </span>
                {meta}
            </div>
            <div className="tb-pcard__badges">
                {player.comments && (
                    <Tooltip title={player.comments}>
                        <MessageOutlined className="tb-pcard__note" aria-label="Has a note" />
                    </Tooltip>
                )}
                {/* Shirt in the team colour with the number printed on it. */}
                {player.jerseyNumber ? (
                    <Tooltip title={`Shirt number ${player.jerseyNumber}`}>
                        <span className="tb-pcard__kit" aria-label={`Shirt number ${player.jerseyNumber}`}>
                            <svg viewBox="0 0 24 22" aria-hidden focusable="false">
                                <path d="M8 1.5 3.6 3.6 0.8 8.2l3.4 2.6L6 9.9V21h12V9.9l1.8 0.9 3.4-2.6-2.8-4.6L16 1.5c-0.9 2-2.3 2.9-4 2.9S8.9 3.5 8 1.5Z" />
                            </svg>
                            <span>{player.jerseyNumber}</span>
                        </span>
                    </Tooltip>
                ) : null}
                {action}
                {showOptions && (
                    <Dropdown menu={menu} trigger={["click"]} placement="bottomRight">
                        <Button
                            type="text"
                            size="small"
                            aria-label={`Options for ${player.playerName}`}
                            icon={<MoreOutlined />}
                            onClick={(e) => e.preventDefault()}
                        />
                    </Dropdown>
                )}
            </div>
        </div>
    );

    return body;
};

export default PlayerCard;
