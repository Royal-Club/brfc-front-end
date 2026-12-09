import React, { useState } from "react";
import { Button, Input, InputNumber, Modal, Typography, message } from "antd";
import { SearchOutlined } from "@ant-design/icons";
import { IFixture } from "../../../state/features/fixtures/fixtureTypes";
import { useRecordMatchEventMutation } from "../../../state/features/fixtures/fixturesSlice";
import { calculateElapsedMinutes } from "../../../utils/matchTimeUtils";
import useMatchClock from "../../../hooks/useMatchClock";
import MatchEventIcon from "./MatchEventIcon";

const { Text } = Typography;

interface QuickEventRecorderProps {
  matchId: number;
  fixture: IFixture | null;
  homeTeamPlayers?: Array<{ id: number; name: string }>;
  awayTeamPlayers?: Array<{ id: number; name: string }>;
  onSuccess?: () => void;
  /** SUPERADMIN: may still add events once the match is completed, as the server allows. */
  canEditCompleted?: boolean;
}

const EVENT_TYPES = [
  { value: "GOAL", label: "Goal", hint: "Scorer and assist" },
  { value: "OWN_GOAL", label: "Own goal", hint: "Counts for the other side" },
  { value: "YELLOW_CARD", label: "Yellow card", hint: "Booked" },
  { value: "RED_CARD", label: "Red card", hint: "Sent off" },
  { value: "SUBSTITUTION", label: "Substitution", hint: "Player change" },
  { value: "PENALTY_SAVE", label: "Penalty save", hint: "Keeper stops a penalty" },
  { value: "INJURY", label: "Injury", hint: "Player hurt" },
];

/** Past this many players a squad gets a search box above its buttons. */
const SEARCH_FROM = 12;

const NOT_PLAYING = { matchStatus: "SCHEDULED" };

/** A grid of players to tap, with a search box once the squad is long. */
function PlayerPicker({
  players,
  value,
  onChange,
  allowClear = false,
}: {
  players: Array<{ id: number; name: string }>;
  value: number | null;
  onChange: (id: number | null) => void;
  allowClear?: boolean;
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
      <div className="mx-pickgrid">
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

export default function QuickEventRecorder({
  matchId,
  fixture,
  homeTeamPlayers = [],
  awayTeamPlayers = [],
  onSuccess,
  canEditCompleted = false,
}: QuickEventRecorderProps) {
  const [recordEvent, { isLoading }] = useRecordMatchEventMutation();
  const [selectedEventType, setSelectedEventType] = useState<string | null>(null);
  const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null);
  const [selectedPlayerId, setSelectedPlayerId] = useState<number | null>(null);
  const [assistPlayerId, setAssistPlayerId] = useState<number | null>(null);
  const [manualEventMinute, setManualEventMinute] = useState<number | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  // Re-renders each second while the match runs, so the minute shown keeps up.
  useMatchClock(fixture ?? NOT_PLAYING);

  // The current match minute, read the way the server reads the clock (paused time excluded).
  const calculateElapsedTime = (): number => {
    if (!fixture) return 0;
    return Math.min(calculateElapsedMinutes(fixture), 150);
  };

  const handleEventTypeClick = (eventType: string) => {
    setSelectedEventType(eventType);
    setModalVisible(true);
  };

  const handleRecordEvent = async () => {
    if (!selectedEventType || !selectedTeamId || !selectedPlayerId) {
      message.error("Please select event type, team, and player");
      return;
    }

    // For GOAL events, assist player is optional but recommended
    if (selectedEventType === "GOAL" && !assistPlayerId) {
      Modal.confirm({
        title: "No Assist Recorded",
        content: "No assist player selected. Do you want to record the goal without an assist?",
        okText: "Record Without Assist",
        cancelText: "Cancel",
        onOk: async () => {
          await submitEvent();
        },
      });
      return;
    }

    await submitEvent();
  };

  const submitEvent = async () => {
    try {
      const currentMinute = calculateElapsedTime();
      const resolvedMinute =
        manualEventMinute == null
          ? currentMinute
          : Math.max(0, Math.min(150, Math.floor(manualEventMinute)));

      await recordEvent({
        matchId,
        eventType: selectedEventType!,
        playerId: selectedPlayerId!,
        teamId: selectedTeamId!,
        eventTime: resolvedMinute,
        relatedPlayerId: assistPlayerId || undefined, // For GOAL events, this is the assist player
      }).unwrap();

      message.success("Event recorded successfully");
      resetForm();
      onSuccess?.();
    } catch (error: any) {
      console.error("Failed to record event:", error);
      message.error(error?.data?.message || "Failed to record event");
    }
  };

  const resetForm = () => {
    setSelectedEventType(null);
    setSelectedTeamId(null);
    setSelectedPlayerId(null);
    setAssistPlayerId(null);
    setManualEventMinute(null);
    setModalVisible(false);
  };

  const currentTeamPlayers =
    selectedTeamId === fixture?.homeTeamId
      ? homeTeamPlayers
      : selectedTeamId === fixture?.awayTeamId
      ? awayTeamPlayers
      : [];

  const selectedEvent = EVENT_TYPES.find((e) => e.value === selectedEventType);

  if (!fixture) {
    return (
      <section className="mx-panel mx-recorder">
        <div className="mx-empty">No fixture data available</div>
      </section>
    );
  }

  // The same rule the server applies: events belong to a match being played; a completed
  // match's events are SUPERADMIN's to change.
  const recordingClosedReason =
    fixture.matchStatus === "SCHEDULED"
      ? "Start the match to record its events."
      : fixture.matchStatus === "CANCELLED"
      ? "This match was cancelled, so it has no events."
      : fixture.matchStatus === "COMPLETED" && !canEditCompleted
      ? "The match is completed. Only a superadmin can add events to a completed match."
      : null;
  const isScheduled = recordingClosedReason !== null;
  const correctingCompletedMatch = fixture.matchStatus === "COMPLETED" && canEditCompleted;
  const isOwnGoal = selectedEventType === "OWN_GOAL";
  const isPenaltySave = selectedEventType === "PENALTY_SAVE";
  const minuteNow = calculateElapsedTime();

  const pickTeam = (teamId: number) => {
    setSelectedTeamId(teamId);
    setSelectedPlayerId(null);
    setAssistPlayerId(null);
  };

  return (
    <>
      <section className="mx-panel mx-recorder" aria-label="Record an event">
        <div className="mx-panel__head">
          <h3 className="mx-panel__title">Record an event</h3>
          {!isScheduled && (
            <span className="mx-panel__aside">
              {correctingCompletedMatch ? "Correcting a completed match" : <>Minute <b>{minuteNow}'</b></>}
            </span>
          )}
        </div>

        {isScheduled && <div className="mx-note mx-note--warn">{recordingClosedReason}</div>}
        {correctingCompletedMatch && (
          <div className="mx-note">
            This match is completed. An event added here corrects its result, statistics and standings.
          </div>
        )}

        <div className="mx-rec">
          {EVENT_TYPES.map((event) => (
            <button
              key={event.value}
              type="button"
              className={`mx-rec__btn mx-rec__btn--${event.value.toLowerCase()}`}
              onClick={() => handleEventTypeClick(event.value)}
              disabled={isScheduled}
            >
              <span className="mx-rec__icon">
                <MatchEventIcon type={event.value} size={24} />
              </span>
              <span className="mx-rec__text">
                <b>{event.label}</b>
                <small>{event.hint}</small>
              </span>
            </button>
          ))}
        </div>
      </section>

      <Modal
        title={
          <div className="mx-recmodal__title">
            <MatchEventIcon type={selectedEventType || "GOAL"} size={26} />
            <div>
              <div>Record {selectedEvent?.label.toLowerCase()}</div>
              <Text type="secondary" style={{ fontSize: 12.5, fontWeight: 400 }}>
                {fixture.homeTeamName} v {fixture.awayTeamName} · minute {minuteNow}'
              </Text>
            </div>
          </div>
        }
        open={modalVisible}
        onCancel={resetForm}
        onOk={handleRecordEvent}
        okText={selectedEventType === "GOAL" && !assistPlayerId
          ? "Record Goal (No Assist)"
          : "Record Event"}
        confirmLoading={isLoading}
        width={540}
        okButtonProps={{ disabled: !selectedTeamId || !selectedPlayerId }}
        destroyOnClose
      >
        <div className="mx-recmodal">
          {/* Team Selection */}
          <div className="mx-recmodal__step">
            <Text strong>
              {isOwnGoal
                ? "Team of the player who scored it"
                : isPenaltySave
                ? "Goalkeeper's team"
                : "Team"}
            </Text>
            <div className="mx-pickgrid mx-pickgrid--teams">
              {[
                { id: fixture.homeTeamId, name: fixture.homeTeamName },
                { id: fixture.awayTeamId, name: fixture.awayTeamName },
              ].map((team) => (
                <Button
                  key={team.id}
                  size="large"
                  type={selectedTeamId === team.id ? "primary" : "default"}
                  aria-pressed={selectedTeamId === team.id}
                  onClick={() => pickTeam(team.id)}
                >
                  <span className="mx-pickgrid__name">{team.name}</span>
                </Button>
              ))}
            </div>
            {isOwnGoal && selectedTeamId && (
              <Text type="secondary" style={{ fontSize: 12 }}>
                The goal counts for{" "}
                {selectedTeamId === fixture.homeTeamId ? fixture.awayTeamName : fixture.homeTeamName}.
              </Text>
            )}
          </div>

          {/* Player Selection */}
          {selectedTeamId && (
            <div className="mx-recmodal__step">
              <Text strong>
                {selectedEventType === "GOAL"
                  ? "Who scored?"
                  : isOwnGoal
                  ? "Who scored it?"
                  : isPenaltySave
                  ? "Who saved it?"
                  : "Player"}
              </Text>
              {currentTeamPlayers.length === 0 ? (
                <Text type="secondary">No players are listed for this team.</Text>
              ) : (
                <PlayerPicker
                  key={selectedTeamId}
                  players={currentTeamPlayers}
                  value={selectedPlayerId}
                  onChange={(value) => {
                    setSelectedPlayerId(value);
                    // A new scorer cannot keep the old assist if it was themselves.
                    if (selectedEventType === "GOAL" && value === assistPlayerId) {
                      setAssistPlayerId(null);
                    }
                  }}
                />
              )}
            </div>
          )}

          {/* Assist Player Selection (only for GOAL events) */}
          {selectedEventType === "GOAL" && selectedPlayerId && (
            <div className="mx-recmodal__step">
              <Text strong>
                Assist <Text type="secondary" style={{ fontWeight: 400 }}>(optional, tap again to clear)</Text>
              </Text>
              <PlayerPicker
                key={`assist-${selectedTeamId}`}
                players={currentTeamPlayers.filter((player) => player.id !== selectedPlayerId)}
                value={assistPlayerId}
                onChange={setAssistPlayerId}
                allowClear
              />
            </div>
          )}

          <div className="mx-recmodal__step mx-recmodal__minute">
            <Text strong>Minute</Text>
            <InputNumber
              min={0}
              max={150}
              step={1}
              value={manualEventMinute}
              onChange={(value) => setManualEventMinute(typeof value === "number" ? value : null)}
              placeholder={`Now (${minuteNow}')`}
            />
            <Text type="secondary" style={{ fontSize: 12 }}>
              Leave empty to use the match clock.
            </Text>
          </div>
        </div>
      </Modal>
    </>
  );
}
