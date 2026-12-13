import React, { useState } from "react";
import { Input } from "antd";
import { SearchOutlined, UsergroupAddOutlined } from "@ant-design/icons";
import { Draggable, Droppable } from "react-beautiful-dnd";
import PlayerCard from "./PlayerCard";
import TeamPicker from "./TeamPicker";
import { Player, Team } from "../tournamentTypes";

/** A confirmed player not yet in a squad, with their RSVP details. */
export type BenchPlayer = Player & { employeeId?: string; comments?: string };

/** The droppable id of the bench: a squad player dropped here leaves their squad. */
export const BENCH_ID = "players";

interface PlayerBenchProps {
    players: BenchPlayer[];
    teams: Team[];
    canManage: boolean;
    /** Players a side, for how full each squad is in the + menu. */
    teamSize?: number;
    onAdd: (playerId: number, teamId: number) => void;
}

/**
 * Confirmed players not yet in a squad: dragged onto one, or added with the + beside their name.
 * A squad player dragged back here leaves their squad.
 */
const PlayerBench: React.FC<PlayerBenchProps> = ({ players, teams, canManage, teamSize, onAdd }) => {
    const [search, setSearch] = useState("");
    const query = search.trim().toLowerCase();
    const shown = query ? players.filter((p) => p.playerName.toLowerCase().includes(query)) : players;
    const canPlace = canManage && teams.length > 0;

    const emptyText = query
        ? "No players match your search."
        : teams.some((t) => t.players.length > 0)
          ? "Everyone who confirmed is in a squad."
          : "No confirmed players yet.";

    return (
        <section className="tb-bench" aria-label="Available players">
            <div className="tb-bench__head">
                <h2 className="tb-bench__title">
                    <UsergroupAddOutlined /> Available players
                    <span className="tb-bench__count">{players.length}</span>
                </h2>
                {canManage && players.length > 0 && (
                    <span className="tb-bench__hint">
                        {canPlace ? (
                            <>
                                <span className="tb-hint--pointer">Drag onto a squad, or use +</span>
                                <span className="tb-hint--touch">Tap + to put a player in a squad</span>
                            </>
                        ) : (
                            "Add a squad first, then place them."
                        )}
                    </span>
                )}
                {players.length > 0 && (
                    <Input
                        className="tb-bench__search"
                        placeholder="Search players"
                        aria-label="Search available players"
                        prefix={<SearchOutlined />}
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        allowClear
                    />
                )}
            </div>

            <Droppable droppableId={BENCH_ID} isDropDisabled={!canManage}>
                {(provided, snapshot) => (
                    <div
                        ref={provided.innerRef}
                        {...provided.droppableProps}
                        className={`tb-bench__list team-player-container${snapshot.isDraggingOver ? " is-over" : ""}`}
                    >
                        {shown.length > 0 ? (
                            shown.map((player, index) => (
                                <Draggable
                                    key={player.playerId}
                                    draggableId={String(player.playerId)}
                                    index={index}
                                    isDragDisabled={!canManage}
                                >
                                    {(drag, dragSnapshot) => (
                                        <div
                                            ref={drag.innerRef}
                                            {...drag.draggableProps}
                                            {...drag.dragHandleProps}
                                            className={`tb-player${dragSnapshot.isDragging ? " is-dragging" : ""}`}
                                            style={{
                                                ...(dragSnapshot.isDragging ? { borderColor: "#C6A15B" } : null),
                                                ...drag.draggableProps.style,
                                            }}
                                        >
                                            <PlayerCard
                                                player={player}
                                                action={
                                                    canPlace ? (
                                                        <TeamPicker
                                                            playerName={player.playerName}
                                                            teams={teams}
                                                            teamSize={teamSize}
                                                            onPick={(teamId) => onAdd(player.playerId, teamId)}
                                                        />
                                                    ) : undefined
                                                }
                                            />
                                        </div>
                                    )}
                                </Draggable>
                            ))
                        ) : (
                            <div className="tb-bench__empty">{emptyText}</div>
                        )}
                        {provided.placeholder}
                    </div>
                )}
            </Droppable>
        </section>
    );
};

export default PlayerBench;
