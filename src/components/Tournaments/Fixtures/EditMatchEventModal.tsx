import React, { useState } from "react";
import { InputNumber, Modal, Typography, message } from "antd";
import { IMatchEvent, IUpdateMatchEventRequest } from "../../../state/features/fixtures/fixtureTypes";
import { useUpdateMatchEventMutation } from "../../../state/features/fixtures/fixturesSlice";
import { PROXY_LABEL } from "../../../utils/matchResult";
import MatchEventForm, { EventDraft, MatchSides, SquadPlayer, hasScorer, takesAssist, takesProxy } from "./MatchEventForm";
import MatchEventIcon, { eventLabel } from "./MatchEventIcon";

const { Text } = Typography;

/** The server's own events: kick-off and full time. */
export const isSystemEvent = (event: Pick<IMatchEvent, "eventType">) =>
  event.eventType === "MATCH_STARTED" || event.eventType === "MATCH_COMPLETED";

/** The red card the server adds for a second yellow: it follows that yellow. */
export const isSecondYellowRed = (event: Pick<IMatchEvent, "eventType" | "details">) =>
  event.eventType === "RED_CARD" && event.details === "AUTO_SECOND_YELLOW";

/** Events only the minute of which can be corrected; everything else about any other event can. */
export const minuteOnly = (event: IMatchEvent) => isSystemEvent(event) || isSecondYellowRed(event);

const draftOf = (event: IMatchEvent): EventDraft => ({
  eventType: event.eventType,
  teamId: event.teamId ?? null,
  playerId: event.playerId ?? null,
  proxy: !!event.proxy,
  assistId: takesAssist(event.eventType) ? event.relatedPlayerId ?? null : null,
  minute: event.eventTime ?? 0,
});

/**
 * A team's squad with the event's own players in it, so a player who has since left the squad
 * still shows as picked rather than vanishing from the form.
 */
const withEventPlayers = (squad: SquadPlayer[], teamId: number, event: IMatchEvent): SquadPlayer[] => {
  if (event.teamId !== teamId) return squad;
  const missing = [
    { id: event.playerId, name: event.playerName },
    { id: event.relatedPlayerId, name: event.relatedPlayerName },
  ].filter((p): p is SquadPlayer => p.id != null && !!p.name && !squad.some((member) => member.id === p.id));
  return [...squad, ...missing];
};

const errorText = (error: any) => {
  const data = error?.data || error?.error || error;
  return data?.message || data?.detail || data?.error || "Couldn't save the change";
};

interface Props {
  event: IMatchEvent;
  matchId: number;
  sides: MatchSides;
  homeTeamPlayers: SquadPlayer[];
  awayTeamPlayers: SquadPlayer[];
  onClose: () => void;
}

/**
 * Corrects a recorded event in full: what happened, the team, the player, a goal's assist and the
 * minute, checked by the server as a new event is. The score, the cards, the statistics and the
 * points follow. Kick-off, full time and a second yellow's red card change only their minute.
 */
export default function EditMatchEventModal({ event, matchId, sides, homeTeamPlayers, awayTeamPlayers, onClose }: Props) {
  const [updateMatchEvent, { isLoading }] = useUpdateMatchEventMutation();
  const [draft, setDraft] = useState<EventDraft>(() => draftOf(event));
  const onlyMinute = minuteOnly(event);
  const complete = draft.minute != null && (onlyMinute || (!!draft.eventType && draft.teamId != null && hasScorer(draft)));

  const save = async () => {
    if (!complete) return;
    const eventTime = Math.max(0, Math.min(150, Math.floor(draft.minute!)));
    const body: IUpdateMatchEventRequest = onlyMinute
      ? { eventTime }
      : {
          eventTime,
          eventType: draft.eventType!,
          teamId: draft.teamId!,
          // A proxy's goal names nobody; anything else names its player.
          ...(draft.proxy && takesProxy(draft.eventType) ? { proxy: true } : { playerId: draft.playerId! }),
          relatedPlayerId: takesAssist(draft.eventType) ? draft.assistId : null,
        };
    try {
      await updateMatchEvent({ matchId, eventId: event.id, body }).unwrap();
      message.success("Event updated");
      onClose();
    } catch (error) {
      message.error(errorText(error));
    }
  };

  return (
    <Modal
      open
      title={
        <div className="mx-recmodal__title">
          <MatchEventIcon type={draft.eventType || event.eventType} size={26} />
          <div>
            <div>Edit {eventLabel(event.eventType).toLowerCase()}</div>
            <Text type="secondary" style={{ fontSize: 12.5, fontWeight: 400 }}>
              {sides.homeTeamName} v {sides.awayTeamName}
              {event.proxy ? ` · ${PROXY_LABEL}` : event.playerName && !isSystemEvent(event) ? ` · ${event.playerName}` : ""}
            </Text>
          </div>
        </div>
      }
      onCancel={onClose}
      onOk={save}
      okText="Save changes"
      okButtonProps={{ disabled: !complete }}
      confirmLoading={isLoading}
      width={onlyMinute ? 420 : 560}
    >
      {onlyMinute ? (
        <div className="mx-recmodal">
          {isSecondYellowRed(event) && (
            <div className="mx-note">This red card comes with the second yellow. To change who it is for, edit that yellow card.</div>
          )}
          <div className="mx-recmodal__step mx-recmodal__minute">
            <Text strong>Minute</Text>
            <InputNumber
              aria-label="Minute"
              min={0}
              max={150}
              step={1}
              value={draft.minute}
              onChange={(value) => setDraft({ ...draft, minute: typeof value === "number" ? value : null })}
            />
          </div>
        </div>
      ) : (
        <MatchEventForm
          draft={draft}
          onChange={setDraft}
          sides={sides}
          homeTeamPlayers={withEventPlayers(homeTeamPlayers, sides.homeTeamId, event)}
          awayTeamPlayers={withEventPlayers(awayTeamPlayers, sides.awayTeamId, event)}
          pickType
        />
      )}
    </Modal>
  );
}
