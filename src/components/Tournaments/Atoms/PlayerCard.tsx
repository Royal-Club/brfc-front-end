import React from "react";
import { Avatar, Button, Dropdown, Tooltip } from "antd";
import type { MenuProps } from "antd";
import { Player } from "../tournamentTypes";
import { toAbsolutePlayerPhotoUrl } from "../../../utils/playerPhotoUtils";
import { initialsOf } from "../squadUtils";
import {
    MoreOutlined,
    CrownOutlined,
    EditOutlined,
    MessageOutlined,
    UserDeleteOutlined,
    SafetyOutlined,
} from "@ant-design/icons";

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
    /** Team kit colour for the shirt number; neutral gold when the player is unassigned. */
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
            { type: "divider" as const },
            { key: "remove", icon: <UserDeleteOutlined />, label: "Remove from team", danger: true },
        ],
        onClick: ({ key }) => {
            if (key === "edit") handleEditDetails?.();
            if (key === "gk-on") handleAddPosition?.();
            if (key === "gk-off") handleRemovePosition?.();
            if (key === "captain") handleToggleCaptain?.();
            if (key === "remove") handleRemovePlayer?.();
        },
    };

    const body = (
        <div className="tb-pcard">
            {/* A plain avatar, not the click-to-enlarge one: the whole row is the drag handle, and
                the grab cursor says so without a grip icon taking up room. */}
            <Avatar
                className="tb-pcard__avatar"
                size={30}
                src={photoSrc}
                alt=""
                draggable={false}
                style={{ "--c": accentColor } as React.CSSProperties}
            >
                {initialsOf(player.playerName)}
            </Avatar>
            <div className="tb-pcard__text">
                <span className="tb-pcard__name" title={player.playerName}>
                    {player.playerName || "processing..."}
                </span>
                {player.employeeId && (
                    <span className="tb-pcard__sub">
                        ID {player.employeeId}
                    </span>
                )}
            </div>
            <div className="tb-pcard__badges">
                {/* Shirt number beside the badges, so names stay lined up whether or not one is set. */}
                {player.jerseyNumber ? (
                    <Tooltip title={`Jersey #${player.jerseyNumber}`}>
                        <span className="tb-pcard__num" style={{ "--c": accentColor } as React.CSSProperties}>
                            #{player.jerseyNumber}
                        </span>
                    </Tooltip>
                ) : null}
                {player.comments && (
                    <Tooltip title={player.comments}>
                        <MessageOutlined className="tb-pcard__note" aria-label="Has a note" />
                    </Tooltip>
                )}
                {player.isCaptain && (
                    <Tooltip title="Captain">
                        <CrownOutlined style={{ color: "#F5B841", fontSize: 15 }} />
                    </Tooltip>
                )}
                {isKeeper && (
                    <Tooltip title="Goalkeeper">
                        <img
                            src={require("./../../../assets/red-gloves.png")}
                            alt="goalkeeper"
                            style={{ width: 18 }}
                        />
                    </Tooltip>
                )}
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
