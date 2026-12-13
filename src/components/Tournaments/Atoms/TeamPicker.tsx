import React from "react";
import { Button, Dropdown } from "antd";
import { PlusOutlined } from "@ant-design/icons";
import { teamColor } from "../squadUtils";

/** A squad's kit colour as a dot, to tell the squads apart in a list. */
export const TeamDot: React.FC<{ teamId: number }> = ({ teamId }) => (
    <span className="tb-dot" style={{ background: teamColor(teamId) }} aria-hidden />
);

interface TeamPickerProps {
    playerName: string;
    teams: { teamId: number; teamName: string; players: unknown[] }[];
    /** Players a side, to show how full each squad is. */
    teamSize?: number;
    onPick: (teamId: number) => void;
}

/**
 * The + on an available player: the squads to add them to, each with how many it has. A tap does
 * what a drag does, and on a phone, where the squads may be a long way up the page, it is the easy
 * way.
 */
const TeamPicker: React.FC<TeamPickerProps> = ({ playerName, teams, teamSize, onPick }) => (
    <Dropdown
        trigger={["click"]}
        placement="bottomRight"
        menu={{
            items: [
                {
                    key: "to",
                    type: "group",
                    label: "Add to",
                    children: teams.map((t) => ({
                        key: String(t.teamId),
                        icon: <TeamDot teamId={t.teamId} />,
                        label: (
                            <span className="tb-pick">
                                <span className="tb-pick__name">{t.teamName}</span>
                                <span className="tb-pick__count">
                                    {t.players.length}
                                    {teamSize ? `/${teamSize}` : ""}
                                </span>
                            </span>
                        ),
                    })),
                },
            ],
            onClick: ({ key }) => onPick(Number(key)),
        }}
    >
        <Button
            className="tb-add"
            size="small"
            shape="circle"
            icon={<PlusOutlined />}
            aria-label={`Add ${playerName} to a squad`}
            onClick={(e) => e.preventDefault()}
        />
    </Dropdown>
);

export default TeamPicker;
