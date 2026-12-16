import React, { useState } from "react";
import { Button, Input, InputNumber, Typography } from "antd";
import { SearchOutlined } from "@ant-design/icons";
import MatchEventIcon from "./MatchEventIcon";

const { Text } = Typography;

/** A squad member to pick. */
export interface SquadPlayer {
  id: number;
  name: string;
}

/** The two sides of the match. */
export interface MatchSides {
  homeTeamId: number;
  homeTeamName: string;
  awayTeamId: number;
  awayTeamName: string;
}

/** An event being recorded or corrected: null wherever nothing is picked yet. */
export interface EventDraft {
  eventType: string | null;
  teamId: number | null;
  playerId: number | null;
  /** A goal's assist. */
  assistId: number | null;
  minute: number | null;
}

export const EMPTY_DRAFT: EventDraft = { eventType: null, teamId: null, playerId: null, assistId: null, minute: null };

/** What a person records, in the recorder's order. */
export const EVENT_TYPES = [
  { value: "GOAL", label: "Goal", hint: "Scorer and assist" },
  { value: "OWN_GOAL", label: "Own goal", hint: "Counts for the other side" },
  { value: "YELLOW_CARD", label: "Yellow card", hint: "Booked" },
  { value: "RED_CARD", label: "Red card", hint: "Sent off" },
  { value: "SUBSTITUTION", label: "Substitution", hint: "Player change" },
  { value: "PENALTY_SAVE", label: "Penalty save", hint: "Keeper stops a penalty" },
  { value: "INJURY", label: "Injury", hint: "Player hurt" },
];

/** Only a goal names a second player: its assist. */
export const takesAssist = (eventType: string | null) => eventType === "GOAL";

/**
 * A change to the draft, dropping what no longer fits it: another team clears the players picked
 * from the first, a type that takes no assist clears the assist, and a scorer cannot assist
 * themselves.
 */
export const changeDraft = (draft: EventDraft, change: Partial<EventDraft>): EventDraft => {
  const next = { ...draft, ...change };
  if (change.teamId !== undefined && change.teamId !== draft.teamId) {
    next.playerId = null;
    next.assistId = null;
  }
  if (!takesAssist(next.eventType) || (next.assistId != null && next.assistId === next.playerId)) {
    next.assistId = null;
  }
  return next;
};

/** Past this many players a squad gets a search box above its buttons. */
const SEARCH_FROM = 12;

/** A grid of players to tap, with a search box once the squad is long. */
export function PlayerPicker({
  players,
  value,
  onChange,
  allowClear = false,
  label,
}: {
  players: SquadPlayer[];
  value: number | null;
  onChange: (id: number | null) => void;
  allowClear?: boolean;
  /** Names the group for a screen reader. */
  label?: string;
}) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const matches = needle ? players.filter((player) => player.name.toLowerCase().includes(needle)) : players;

  return (
    <>
      {players.length > SEARCH_FROM && (
        <Input
          allowClear
          prefix={<SearchOutlined />}
          placeholder="Find a player"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          style={{ marginBottom: 8 }}
        />
      )}
      <div className="mx-pickgrid" role="group" aria-label={label}>
        {matches.map((player) => {
          const selected = value === player.id;
          return (
            <Button
              key={player.id}
              type={selected ? "primary" : "default"}
              aria-pressed={selected}
              title={player.name}
              onClick={() => onChange(selected && allowClear ? null : player.id)}
            >
              <span className="mx-pickgrid__name">{player.name}</span>
            </Button>
          );
        })}
        {matches.length === 0 && <Text type="secondary">No player matches “{query}”.</Text>}
      </div>
    </>
  );
}

interface Props {
  draft: EventDraft;
  onChange: (draft: EventDraft) => void;
  sides: MatchSides;
  homeTeamPlayers: SquadPlayer[];
  awayTeamPlayers: SquadPlayer[];
  /** Offers the event type too, for a correction: the recorder picks it before the form opens. */
  pickType?: boolean;
  /** Shown in an empty minute box. */
  minutePlaceholder?: string;
  /** A line under the minute. */
  minuteHint?: string;
}

/**
 * Who and what an event is, step by step: its type (when asked for), the team, the player, a goal's
 * assist, and the minute. Each step appears once the one before is picked; picking anew drops what
 * no longer fits (see changeDraft).
 */
export default function MatchEventForm({
  draft,
  onChange,
  sides,
  homeTeamPlayers,
  awayTeamPlayers,
  pickType = false,
  minutePlaceholder,
  minuteHint,
}: Props) {
  const set = (change: Partial<EventDraft>) => onChange(changeDraft(draft, change));
  const { eventType, teamId, playerId, assistId } = draft;
  const isOwnGoal = eventType === "OWN_GOAL";
  const isPenaltySave = eventType === "PENALTY_SAVE";
  const squad = teamId === sides.homeTeamId ? homeTeamPlayers : teamId === sides.awayTeamId ? awayTeamPlayers : [];

  return (
    <div className="mx-recmodal">
      {pickType && (
        <div className="mx-recmodal__step">
          <Text strong>What happened</Text>
          <div className="mx-pickgrid mx-pickgrid--types" role="group" aria-label="Event type">
            {EVENT_TYPES.map((type) => (
              <Button
                key={type.value}
                type={eventType === type.value ? "primary" : "default"}
                aria-pressed={eventType === type.value}
                icon={<MatchEventIcon type={type.value} size={16} />}
                onClick={() => set({ eventType: type.value })}
              >
                <span className="mx-pickgrid__name">{type.label}</span>
              </Button>
            ))}
          </div>
        </div>
      )}

      <div className="mx-recmodal__step">
        <Text strong>{isOwnGoal ? "Team of the player who scored it" : isPenaltySave ? "Goalkeeper's team" : "Team"}</Text>
        <div className="mx-pickgrid mx-pickgrid--teams" role="group" aria-label="Team">
          {[
            { id: sides.homeTeamId, name: sides.homeTeamName },
            { id: sides.awayTeamId, name: sides.awayTeamName },
          ].map((team) => (
            <Button
              key={team.id}
              size="large"
              type={teamId === team.id ? "primary" : "default"}
              aria-pressed={teamId === team.id}
              onClick={() => set({ teamId: team.id })}
            >
              <span className="mx-pickgrid__name">{team.name}</span>
            </Button>
          ))}
        </div>
        {isOwnGoal && teamId && (
          <Text type="secondary" style={{ fontSize: 12 }}>
            The goal counts for {teamId === sides.homeTeamId ? sides.awayTeamName : sides.homeTeamName}.
          </Text>
        )}
      </div>

      {teamId && (
        <div className="mx-recmodal__step">
          <Text strong>
            {eventType === "GOAL" ? "Who scored?" : isOwnGoal ? "Who scored it?" : isPenaltySave ? "Who saved it?" : "Player"}
          </Text>
          {squad.length === 0 ? (
            <Text type="secondary">No players are listed for this team.</Text>
          ) : (
            <PlayerPicker key={teamId} label="Player" players={squad} value={playerId} onChange={(id) => set({ playerId: id })} />
          )}
        </div>
      )}

      {takesAssist(eventType) && playerId && (
        <div className="mx-recmodal__step">
          <Text strong>
            Assist <Text type="secondary" style={{ fontWeight: 400 }}>(optional, tap again to clear)</Text>
          </Text>
          <PlayerPicker
            key={`assist-${teamId}`}
            label="Assist"
            players={squad.filter((player) => player.id !== playerId)}
            value={assistId}
            onChange={(id) => set({ assistId: id })}
            allowClear
          />
        </div>
      )}

      <div className="mx-recmodal__step mx-recmodal__minute">
        <Text strong>Minute</Text>
        <InputNumber
          aria-label="Minute"
          min={0}
          max={150}
          step={1}
          value={draft.minute}
          onChange={(value) => set({ minute: typeof value === "number" ? value : null })}
          placeholder={minutePlaceholder}
        />
        {minuteHint && (
          <Text type="secondary" style={{ fontSize: 12 }}>
            {minuteHint}
          </Text>
        )}
      </div>
    </div>
  );
}
