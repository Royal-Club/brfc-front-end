import React, { useMemo, useState } from "react";
import { Dropdown, Form, InputNumber, Modal, Spin, Tooltip, message } from "antd";
import type { MenuProps } from "antd";
import { DeleteOutlined, EditOutlined, MoreOutlined, RightOutlined } from "@ant-design/icons";
import { useSelector } from "react-redux";
import { IMatchEvent } from "../../../state/features/fixtures/fixtureTypes";
import { useGetMatchEventsQuery, useDeleteMatchEventMutation, useUpdateMatchEventMutation } from "../../../state/features/fixtures/fixturesSlice";
import { selectLoginInfo } from "../../../state/slices/loginInfoSlice";
import { canConductMatches, isSuperAdmin } from "../../../utils/roleUtils";
import { goalCreditedTeamId, isScoringEvent, OWN_GOAL_LABEL } from "../../../utils/matchResult";
import { serverTime } from "../../../utils/matchTime";
import MatchEventIcon, { eventLabel } from "./MatchEventIcon";
import { teamInitials } from "./MatchScoreboard";

interface MatchEventTimelineProps {
  matchId: number;
  homeTeamId: number;
  awayTeamId: number;
  homeTeamName?: string;
  awayTeamName?: string;
  matchDurationMinutes?: number;
  elapsedTimeSeconds?: number;
  startedAt?: string | null;
  completedAt?: string | null;
  /** Decides who may edit or delete events, as on the server. */
  matchStatus?: string;
  /** Shows only the latest few, newest first, with no order switch. */
  limit?: number;
  title?: string;
  /** Offers a link to the full timeline, for the short list on the live control tab. */
  onShowAll?: () => void;
}

const isSystemEvent = (event: IMatchEvent) =>
  event.eventType === "MATCH_STARTED" || event.eventType === "MATCH_COMPLETED";

/** Kick-off first and the final whistle last, whatever minute they were stamped with. */
const phaseOf = (event: IMatchEvent) =>
  event.eventType === "MATCH_STARTED" ? 0 : event.eventType === "MATCH_COMPLETED" ? 2 : 1;

const clockText = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/** The legend: what happened in the match, counted. Own goals count with the goals. */
const LEGEND = [
  { key: "goals", icon: "GOAL", types: ["GOAL", "OWN_GOAL"], one: "goal", many: "goals" },
  { key: "yellow", icon: "YELLOW_CARD", types: ["YELLOW_CARD"], one: "yellow card", many: "yellow cards" },
  { key: "red", icon: "RED_CARD", types: ["RED_CARD"], one: "red card", many: "red cards" },
  { key: "subs", icon: "SUBSTITUTION", types: ["SUBSTITUTION"], one: "substitution", many: "substitutions" },
  { key: "injury", icon: "INJURY", types: ["INJURY"], one: "injury", many: "injuries" },
  { key: "saves", icon: "PENALTY_SAVE", types: ["PENALTY_SAVE"], one: "penalty save", many: "penalty saves" },
];

export default function MatchEventTimeline({
  matchId,
  homeTeamId,
  awayTeamId,
  homeTeamName,
  awayTeamName,
  matchDurationMinutes,
  elapsedTimeSeconds,
  startedAt,
  completedAt,
  matchStatus,
  limit,
  title = "Match events",
  onShowAll,
}: MatchEventTimelineProps) {
  const [form] = Form.useForm();
  const { data: eventsData, isLoading, refetch } = useGetMatchEventsQuery({ matchId });
  const [deleteMatchEvent] = useDeleteMatchEventMutation();
  const [updateMatchEvent, { isLoading: isUpdating }] = useUpdateMatchEventMutation();
  const [editingEvent, setEditingEvent] = useState<IMatchEvent | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const loginInfo = useSelector(selectLoginInfo);
  const roles = loginInfo.roles || [];
  // The server's rule: whoever runs the match changes its events while it is played; once it is
  // completed, only SUPERADMIN. A cancelled match has none.
  const canChangeEvents =
    matchStatus === "COMPLETED"
      ? isSuperAdmin(roles)
      : matchStatus === "CANCELLED"
      ? false
      : canConductMatches(roles);

  // While a match is being played the newest event is the one people look for.
  const live = matchStatus === "ONGOING" || matchStatus === "PAUSED";
  const [newestFirst, setNewestFirst] = useState(live);
  const showNewestFirst = limit != null || newestFirst;

  const events = useMemo(() => eventsData?.content || [], [eventsData]);

  // The minute an event happened in. eventTime is the source of truth (it may have been typed in or
  // corrected); an event from before the server kept it is timed from kick-off to when it was recorded.
  const minuteOf = (event: IMatchEvent): number => {
    if (event.eventTime !== undefined && event.eventTime !== null) {
      return Math.max(0, Math.floor(Number(event.eventTime) || 0));
    }
    const elapsed = (serverTime(event.createdDate) - serverTime(startedAt)) / 60000;
    return Number.isFinite(elapsed) && elapsed >= 0 ? Math.floor(elapsed) : 0;
  };

  // The final whistle reads the clock as it stopped: the time played, pauses excluded. Matches
  // completed before the clock kept it fall back to kick-off to final whistle, then the set length.
  const fullTimeText = (event: IMatchEvent): string => {
    if (elapsedTimeSeconds) return clockText(elapsedTimeSeconds);
    const played = Math.floor((serverTime(completedAt) - serverTime(startedAt)) / 1000);
    if (Number.isFinite(played) && played >= 0) return clockText(played);
    if (matchDurationMinutes) return `${matchDurationMinutes}:00`;
    if (event.eventTime > 0) return `${event.eventTime}:00`;
    return "0:00";
  };

  const chronological = useMemo(
    () =>
      [...events].sort(
        (a, b) => phaseOf(a) - phaseOf(b) || minuteOf(a) - minuteOf(b) || a.id - b.id
      ),
    // minuteOf reads startedAt only for events without a minute.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [events, startedAt]
  );

  // The score as it stood after each goal, e.g. "2–1".
  const scoreAfter = useMemo(() => {
    const running = new Map<number, string>();
    let home = 0;
    let away = 0;
    chronological.forEach((event) => {
      if (!isScoringEvent(event)) return;
      const credited = goalCreditedTeamId(event, homeTeamId, awayTeamId);
      if (credited === homeTeamId) home += 1;
      else if (credited === awayTeamId) away += 1;
      else return;
      running.set(event.id, `${home}–${away}`);
    });
    return running;
  }, [chronological, homeTeamId, awayTeamId]);

  const regular = chronological.filter((event) => !isSystemEvent(event));
  const ordered = showNewestFirst ? [...chronological].reverse() : chronological;
  const shown = limit != null ? ordered.slice(0, limit) : ordered;

  const handleDeleteEvent = async (eventId: number) => {
    Modal.confirm({
      title: "Delete Event",
      content: "Are you sure you want to delete this event? This action cannot be undone.",
      okText: "Yes, Delete",
      okType: "danger",
      cancelText: "Cancel",
      onOk: async () => {
        try {
          const result = await deleteMatchEvent({ matchId, eventId }).unwrap();
          message.success("Event deleted successfully");
          // Manually refetch events to ensure UI updates immediately
          refetch();
          return result;
        } catch (error: any) {
          console.error("Delete event error:", error);
          // Handle different error statuses - safely extract error message
          let errorMessage = "Failed to delete event";

          try {
            // RTK Query error structure: error.data or error.error
            const errorData = error?.data || error?.error || error;

            // Check status code
            const status = error?.status || errorData?.statusCode || errorData?.status;

            if (status === 409 || status === "CONFLICT") {
              errorMessage = errorData?.message ||
                            errorData?.detail ||
                            errorData?.error ||
                            "Cannot delete events from completed matches. The match has already been completed.";
            } else if (status === 404 || status === "NOT_FOUND") {
              errorMessage = errorData?.message ||
                            errorData?.detail ||
                            "Event not found. It may have already been deleted.";
            } else {
              // Try to extract message from various possible locations
              errorMessage = errorData?.message ||
                           errorData?.detail ||
                           errorData?.error ||
                           error?.message ||
                           (typeof errorData === 'string' ? errorData : "Failed to delete event");
            }
          } catch (parseError) {
            // If error parsing fails, use a safe default message
            console.error("Error parsing error object:", parseError);
            errorMessage = "Failed to delete event. The match may have been completed.";
          }

          message.error(errorMessage);
          // Don't reject the promise - let the modal close after showing the error
          // This prevents uncaught promise rejection errors
        }
      },
    });
  };

  const openEditModal = (event: IMatchEvent) => {
    setEditingEvent(event);
    form.setFieldsValue({
      eventTime: event.eventTime,
    });
    setIsEditModalOpen(true);
  };

  const handleUpdateEvent = async () => {
    if (!editingEvent) return;

    try {
      const values = await form.validateFields();
      await updateMatchEvent({
        matchId,
        eventId: editingEvent.id,
        body: {
          eventTime: Math.max(0, Math.min(150, Math.floor(values.eventTime))),
        },
      }).unwrap();

      message.success("Event updated successfully");
      setIsEditModalOpen(false);
      setEditingEvent(null);
      form.resetFields();
      refetch();
    } catch (error: any) {
      if (error?.errorFields) {
        return;
      }
      const errorData = error?.data || error?.error || error;
      const errorMessage =
        errorData?.message ||
        errorData?.detail ||
        errorData?.error ||
        "Failed to update event";
      message.error(errorMessage);
    }
  };

  const actionsFor = (event: IMatchEvent) => {
    if (!canChangeEvents) return null;
    const items: MenuProps["items"] = [
      { key: "edit", icon: <EditOutlined />, label: "Change minute" },
      { key: "delete", icon: <DeleteOutlined />, label: "Delete event", danger: true },
    ];
    return (
      <Dropdown
        trigger={["click"]}
        placement="bottomRight"
        menu={{
          items,
          onClick: ({ key, domEvent }) => {
            domEvent.stopPropagation();
            if (key === "edit") openEditModal(event);
            else handleDeleteEvent(event.id);
          },
        }}
      >
        <button type="button" className="mx-more" aria-label={`Change or delete: ${eventLabel(event.eventType)}`}>
          <MoreOutlined />
        </button>
      </Dropdown>
    );
  };

  const counts = LEGEND.map((entry) => ({
    ...entry,
    count: regular.filter((event) => entry.types.includes(event.eventType)).length,
  })).filter((entry) => entry.count > 0);

  const emptyNote =
    matchStatus === "SCHEDULED"
      ? "Goals, cards and substitutions show here once the match kicks off."
      : matchStatus === "CANCELLED"
      ? "This match was cancelled."
      : live
      ? "Goals, cards and substitutions show here as they are recorded."
      : "No events were recorded for this match.";

  const renderRow = (event: IMatchEvent) => {
    if (isSystemEvent(event)) {
      const started = event.eventType === "MATCH_STARTED";
      const note = event.description && !/^match (started|completed)\.?$/i.test(event.description.trim())
        ? event.description
        : null;
      return (
        <li key={event.id} className={`mx-tl__sys${started ? "" : " mx-tl__sys--ft"}`}>
          <span className="mx-tl__sysline" aria-hidden="true" />
          <span className="mx-tl__syslabel">
            <b>{eventLabel(event.eventType)}</b>
            <span className="mx-tl__sysclock">{started ? "0:00" : fullTimeText(event)}</span>
            {note && <span className="mx-tl__sysnote">{note}</span>}
          </span>
          <span className="mx-tl__sysline" aria-hidden="true" />
          {actionsFor(event)}
        </li>
      );
    }

    // An own goal sits with the side it counts for; every other event with the player's team.
    const sideTeamId =
      event.eventType === "OWN_GOAL" ? goalCreditedTeamId(event, homeTeamId, awayTeamId) : event.teamId;
    const side = sideTeamId != null && sideTeamId === homeTeamId ? "home" : "away";
    const sideName = side === "home" ? homeTeamName : awayTeamName;
    const score = scoreAfter.get(event.id);
    const goal = isScoringEvent(event);

    return (
      <li key={event.id} className={`mx-tl__row${goal ? " is-goal" : ""}`}>
        <span className="mx-tl__min">{minuteOf(event)}'</span>
        <div className={`mx-tl__ev mx-tl__ev--${side}`}>
          <span className={`mx-tl__icon mx-tl__icon--${event.eventType.toLowerCase()}`}>
            <MatchEventIcon type={event.eventType} size={18} title={eventLabel(event.eventType)} />
          </span>
          <div className="mx-tl__text">
            <div className="mx-tl__who">
              {event.playerName || "Unknown player"}
              {event.eventType === "OWN_GOAL" && <em> {OWN_GOAL_LABEL}</em>}
            </div>
            <div className="mx-tl__what">
              <span>{eventLabel(event.eventType)}</span>
              {score && <b className="mx-tl__score">{score}</b>}
              {event.eventType === "GOAL" && event.relatedPlayerName && (
                <span className="mx-tl__assist">Assist: {event.relatedPlayerName}</span>
              )}
              {event.description && <span className="mx-tl__note">{event.description}</span>}
            </div>
          </div>
          {sideName && (
            <i className="mx-crest mx-crest--xs mx-tl__crest" title={sideName} aria-label={sideName}>
              {teamInitials(sideName)}
            </i>
          )}
          {actionsFor(event)}
        </div>
      </li>
    );
  };

  return (
    <section className="mx-panel mx-events" aria-label={title}>
      <div className="mx-panel__head">
        <h3 className="mx-panel__title">
          {title}
          {regular.length > 0 && <span className="mx-count">{regular.length}</span>}
        </h3>
        {counts.length > 0 && limit == null && (
          <ul className="mx-legend" aria-label="In this match">
            {counts.map((entry) => (
              <Tooltip key={entry.key} title={`${entry.count} ${entry.count === 1 ? entry.one : entry.many}`}>
                <li className="mx-legend__item" aria-label={`${entry.count} ${entry.count === 1 ? entry.one : entry.many}`}>
                  <MatchEventIcon type={entry.icon} size={14} />
                  <span>{entry.count}</span>
                </li>
              </Tooltip>
            ))}
          </ul>
        )}
        {limit == null && chronological.length > 1 && (
          <div className="mx-seg" role="group" aria-label="Order">
            <button type="button" className={`mx-seg__btn${!newestFirst ? " is-on" : ""}`} aria-pressed={!newestFirst} onClick={() => setNewestFirst(false)}>
              Kick-off first
            </button>
            <button type="button" className={`mx-seg__btn${newestFirst ? " is-on" : ""}`} aria-pressed={newestFirst} onClick={() => setNewestFirst(true)}>
              Latest first
            </button>
          </div>
        )}
        {onShowAll && chronological.length > 0 && (
          <button type="button" className="mx-link" onClick={onShowAll}>
            All events <RightOutlined />
          </button>
        )}
      </div>

      {isLoading ? (
        <div className="mx-empty"><Spin /></div>
      ) : chronological.length === 0 ? (
        <div className="mx-empty">
          <MatchEventIcon type="GOAL" size={22} />
          <b>No events yet</b>
          <span>{emptyNote}</span>
        </div>
      ) : (
        <>
          {(homeTeamName || awayTeamName) && (
            <div className="mx-tl__sides" aria-hidden="true">
              <span className="mx-tl__side mx-tl__side--home">
                {homeTeamName}
                <i className="mx-crest mx-crest--xs">{teamInitials(homeTeamName)}</i>
              </span>
              <span />
              <span className="mx-tl__side mx-tl__side--away">
                <i className="mx-crest mx-crest--xs">{teamInitials(awayTeamName)}</i>
                {awayTeamName}
              </span>
            </div>
          )}
          <ol className="mx-tl">{shown.map(renderRow)}</ol>
          {limit != null && ordered.length > shown.length && onShowAll && (
            <button type="button" className="mx-tl__more" onClick={onShowAll}>
              {ordered.length - shown.length} earlier {ordered.length - shown.length === 1 ? "event" : "events"} <RightOutlined />
            </button>
          )}
        </>
      )}

      <Modal
        title="Change the minute"
        open={isEditModalOpen}
        onCancel={() => {
          setIsEditModalOpen(false);
          setEditingEvent(null);
          form.resetFields();
        }}
        onOk={handleUpdateEvent}
        confirmLoading={isUpdating}
        okText="Save"
      >
        {editingEvent && (
          <p style={{ marginBottom: 12 }}>
            {eventLabel(editingEvent.eventType)}
            {editingEvent.playerName ? ` · ${editingEvent.playerName}` : ""}
          </p>
        )}
        <Form form={form} layout="vertical">
          <Form.Item
            name="eventTime"
            label="Event Minute"
            rules={[{ required: true, message: "Minute is required" }]}
          >
            <InputNumber min={0} max={150} step={1} style={{ width: "100%" }} />
          </Form.Item>
        </Form>
      </Modal>
    </section>
  );
}
