import React from "react";
import { TeamOutlined, UsergroupAddOutlined } from "@ant-design/icons";
import { Team } from "../tournamentTypes";

/** One count on the readiness board: how far along, out of how many, when there is a target. */
export interface ReadinessItem {
    key: "squads" | "placed" | "keepers" | "captains";
    label: string;
    value: number;
    /** What the value is counted against; none for a plain count. */
    of?: number;
    title: string;
}

/**
 * How ready the matchday's squads are: how many there are, how many of the confirmed players are in
 * one, and how many squads have a keeper and a captain. Keepers and captains only count once there
 * are squads to give them to.
 */
export const readinessOf = (teams: Team[], available: number): ReadinessItem[] => {
    const placed = teams.reduce((sum, t) => sum + t.players.length, 0);
    const items: ReadinessItem[] = [
        { key: "squads", label: "Squads", value: teams.length, title: "Squads for this matchday" },
        {
            key: "placed",
            label: "Placed",
            value: placed,
            of: placed + available,
            title: "Confirmed players in a squad",
        },
    ];
    if (teams.length === 0) return items;
    return [
        ...items,
        {
            key: "keepers",
            label: "Keepers",
            value: teams.filter((t) => t.players.some((p) => p.playingPosition === "GOALKEEPER")).length,
            of: teams.length,
            title: "Squads with a goalkeeper picked",
        },
        {
            key: "captains",
            label: "Captains",
            value: teams.filter((t) => t.players.some((p) => p.isCaptain)).length,
            of: teams.length,
            title: "Squads with a captain picked",
        },
    ];
};

/** Done once every one is counted, and there is at least one to count. */
const isDone = (item: ReadinessItem) => item.of !== undefined && item.of > 0 && item.value >= item.of;

const ICONS: Record<ReadinessItem["key"], React.ReactNode> = {
    squads: <TeamOutlined />,
    placed: <UsergroupAddOutlined />,
    keepers: <img className="sr-cell__gloves" src={require("../../../assets/red-gloves.png")} alt="" />,
    captains: <span className="sr-cell__armband">C</span>,
};

/**
 * The squads' readiness as a scoreboard strip: each count with its target and a bar that fills to
 * it, gold on the way and green once there.
 */
const SquadReadiness: React.FC<{ teams: Team[]; available: number }> = ({ teams, available }) => (
    <ul className="sr" aria-label="Squad readiness">
        {readinessOf(teams, available).map((item) => {
            const done = isDone(item);
            return (
                <li
                    key={item.key}
                    className={`sr-cell sr-cell--${item.key}${done ? " is-done" : ""}`}
                    title={item.title}
                >
                    <span className="sr-cell__label">
                        <span className="sr-cell__icon" aria-hidden>
                            {ICONS[item.key]}
                        </span>
                        {item.label}
                    </span>
                    <span className="sr-cell__value">
                        {item.value}
                        {item.of !== undefined && <span className="sr-cell__of">/{item.of}</span>}
                    </span>
                    {item.of !== undefined && (
                        <span className="sr-cell__bar" aria-hidden>
                            <i style={{ width: `${item.of ? Math.min(100, (item.value / item.of) * 100) : 0}%` }} />
                        </span>
                    )}
                </li>
            );
        })}
    </ul>
);

export default SquadReadiness;
