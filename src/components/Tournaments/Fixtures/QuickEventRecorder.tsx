import React, { useState } from "react";
import { Modal, Typography, message } from "antd";
import { IFixture } from "../../../state/features/fixtures/fixtureTypes";
import { useRecordMatchEventMutation } from "../../../state/features/fixtures/fixturesSlice";
import { calculateElapsedMinutes } from "../../../utils/matchTimeUtils";
import useMatchClock from "../../../hooks/useMatchClock";
import MatchEventForm, { EMPTY_DRAFT, EVENT_TYPES, EventDraft, hasScorer, takesProxy } from "./MatchEventForm";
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

const NOT_PLAYING = { matchStatus: "SCHEDULED" };

export default function QuickEventRecorder({
  matchId,
  fixture,
  homeTeamPlayers = [],
  awayTeamPlayers = [],
  onSuccess,
  canEditCompleted = false,
}: QuickEventRecorderProps) {
  const [recordEvent, { isLoading }] = useRecordMatchEventMutation();
  const [draft, setDraft] = useState<EventDraft>(EMPTY_DRAFT);
  const [modalVisible, setModalVisible] = useState(false);
  const { eventType: selectedEventType, teamId: selectedTeamId, playerId: selectedPlayerId, assistId: assistPlayerId } = draft;
  // A goal by someone filling in for the team: it counts for the score and names no player.
  const proxy = draft.proxy && takesProxy(selectedEventType);
  // Re-renders each second while the match runs, so the minute shown keeps up.
  useMatchClock(fixture ?? NOT_PLAYING);

  // The current match minute, read the way the server reads the clock (paused time excluded).
  const calculateElapsedTime = (): number => {
    if (!fixture) return 0;
    return Math.min(calculateElapsedMinutes(fixture), 150);
  };

  const handleEventTypeClick = (eventType: string) => {
    setDraft({ ...EMPTY_DRAFT, eventType });
    setModalVisible(true);
  };

  const handleRecordEvent = async () => {
    if (!selectedEventType || !selectedTeamId || !hasScorer(draft)) {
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
        draft.minute == null
          ? currentMinute
          : Math.max(0, Math.min(150, Math.floor(draft.minute)));

      await recordEvent({
        matchId,
        eventType: selectedEventType!,
        ...(proxy ? { proxy: true } : { playerId: selectedPlayerId! }),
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
    setDraft(EMPTY_DRAFT);
    setModalVisible(false);
  };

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
  const minuteNow = calculateElapsedTime();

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
        okButtonProps={{ disabled: !selectedTeamId || !hasScorer(draft) }}
        destroyOnClose
      >
        <MatchEventForm
          draft={draft}
          onChange={setDraft}
          sides={fixture}
          homeTeamPlayers={homeTeamPlayers}
          awayTeamPlayers={awayTeamPlayers}
          minutePlaceholder={`Now (${minuteNow}')`}
          minuteHint="Leave empty to use the match clock."
        />
      </Modal>
    </>
  );
}
