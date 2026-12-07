import React from "react";
import IPlayer from "../../interfaces/IPlayer";
import "./RolePill.css";

/** How a role reads in the UI. Shared by Role Management and the player list. */
export interface RoleMeta {
    label: string;
    color: string;
    /** What the role lets someone do. Only the roles the server checks have one. */
    hint: string;
    /** Display order, most access first. */
    rank: number;
}

export const ROLE_META: Record<string, RoleMeta> = {
    SUPERADMIN: { label: "Super admin", color: "#E0736B", rank: 0, hint: "Full access, including this page and club cash accounts." },
    ADMIN: { label: "Admin", color: "#E8955A", rank: 1, hint: "Club management: players, finance, tournaments, venues." },
    COORDINATOR: { label: "Coordinator", color: "#6E9BFF", rank: 2, hint: "Runs tournaments and matchday: fixtures, teams, resources." },
    ACCOUNTANT: { label: "Accountant", color: "#3DBE74", rank: 3, hint: "Holds club cash in a named account and records money in and out." },
    TEAM_OWNER: { label: "Team owner", color: "#B48CF2", rank: 4, hint: "Bids for players in the auction." },
    PLAYER: { label: "Player", color: "#8792A8", rank: 9, hint: "Club membership itself. Everyone keeps this one." },
};

/** Roles that give access beyond playing and the auction. */
export const STAFF_ROLES = ["SUPERADMIN", "ADMIN", "COORDINATOR", "ACCOUNTANT"];

/** A role the club added for its own bookkeeping: shown by name, ranked after the known ones. */
export const roleMeta = (name: string): RoleMeta =>
    ROLE_META[name] ?? {
        label: name.charAt(0) + name.slice(1).toLowerCase().replace(/_/g, " "),
        color: "#5BB5C9",
        rank: 5,
        hint: "",
    };

export const byRank = (a: { name: string }, b: { name: string }) =>
    roleMeta(a.name).rank - roleMeta(b.name).rank || a.name.localeCompare(b.name);

/** The rank of the most senior role someone holds, for sorting staff to the top. */
export const topRank = (member: IPlayer) => Math.min(9, ...(member.roles ?? []).map(role => roleMeta(role.name).rank));

export const RolePill: React.FC<{ name: string }> = ({ name }) => {
    const meta = roleMeta(name);
    return (
        <span
            className="rm-pill"
            style={{ color: meta.color, background: `${meta.color}1F`, borderColor: `${meta.color}59` }}
            title={meta.hint || undefined}
        >
            {meta.label}
        </span>
    );
};
