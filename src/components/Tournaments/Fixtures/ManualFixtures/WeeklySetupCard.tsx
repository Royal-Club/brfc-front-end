import { CSSProperties, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  DatePicker,
  InputNumber,
  Popconfirm,
  Row,
  Select,
  Tooltip,
  Typography,
  message,
  theme,
} from "antd";
import {
  CalendarOutlined,
  EnvironmentOutlined,
  HolderOutlined,
  ThunderboltOutlined,
  UndoOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import { DragDropContext, Draggable, DropResult, Droppable } from "react-beautiful-dnd";
import dayjs, { Dayjs } from "dayjs";
import utc from "dayjs/plugin/utc";
import { useSetUpWeeklySessionMutation } from "../../../../state/features/manualFixtures/manualFixturesSlice";
import { useGetTournamentSummaryQuery } from "../../../../state/features/tournaments/tournamentsSlice";
import KitBadge from "../KitBadge";
import {
  WEEKLY_DEFAULTS,
  WEEKLY_MAX_TEAMS,
  Kit,
  assignKits,
  fillMatchMinutes,
  longRuns,
  matchCountOptions,
  moveItem,
  planWeeklySession,
  reorderMatches,
} from "../../../../utils/weeklySchedule";

dayjs.extend(utc);

const { Text } = Typography;
const SCHEDULE_ROW_HEIGHT = 48;
/** The match-count choice that lets the booking decide. */
const AS_MANY_AS_FIT = 0;

/** The weekly setup already in place, when the card is opened to change it. */
export interface WeeklySetupExisting {
  matchCount: number;
  teamIds: number[];
  /** UTC, as the server sends it. */
  startDate: string | null;
  endDate: string | null;
}

interface WeeklySetupCardProps {
  tournamentId: number;
  teams: Array<{ teamId: number; teamName: string }>;
  /** Given when a weekly setup exists: the card then replaces it. */
  existing?: WeeklySetupExisting;
  onDone: () => void;
  onClose: () => void;
}

/** "6:30 – 6:45 PM", or "11:45 AM – 12:00 PM" when the match crosses noon. */
function timeRange(start: Date, end: Date): string {
  const from = dayjs(start);
  const to = dayjs(end);
  const sameHalf = from.format("A") === to.format("A");
  return `${from.format(sameHalf ? "h:mm" : "h:mm A")} – ${to.format("h:mm A")}`;
}

function minutesBetween(startUtc: string | null, endUtc: string | null): number | null {
  if (!startUtc || !endUtc) return null;
  const minutes = dayjs.utc(endUtc).diff(dayjs.utc(startUtc), "minute");
  return minutes > 0 ? minutes : null;
}

/**
 * One-step setup for a weekly session of 3 or 4 teams: pick the teams and when the field is booked,
 * check the preview, and the round, its league table and the timed matches are made together.
 */
export default function WeeklySetupCard({
  tournamentId,
  teams,
  existing,
  onDone,
  onClose,
}: WeeklySetupCardProps) {
  const { token } = theme.useToken();
  const [setUpWeeklySession, { isLoading: saving }] = useSetUpWeeklySessionMutation();
  const { data: summary } = useGetTournamentSummaryQuery({ tournamentId });
  const tournament = summary?.content?.[0];

  const [selected, setSelected] = useState<number[]>(() => {
    const inTournament = new Set(teams.map((t) => t.teamId));
    const earlier = existing?.teamIds.filter((id) => inTournament.has(id)) ?? [];
    return earlier.length > 0
      ? earlier
      : teams.slice(0, WEEKLY_MAX_TEAMS).map((t) => t.teamId);
  });
  const [kickOff, setKickOff] = useState<Dayjs | null>(() =>
    existing?.startDate ? dayjs.utc(existing.startDate).local() : null
  );
  const [sessionMinutes, setSessionMinutes] = useState<number | null>(
    () => minutesBetween(existing?.startDate ?? null, existing?.endDate ?? null) ?? WEEKLY_DEFAULTS.sessionMinutes
  );
  const [gapMinutes, setGapMinutes] = useState<number | null>(WEEKLY_DEFAULTS.gapMinutes);
  /** How many matches to play; null for as many as fit. */
  const [matchCount, setMatchCount] = useState<number | null>(
    () => existing?.matchCount ?? WEEKLY_DEFAULTS.matchCount
  );
  /** The match length the manager typed; until then it follows the booking, breaks and count. */
  const [typedMatchMinutes, setTypedMatchMinutes] = useState<{ value: number | null } | null>(null);

  // The session kicks off when the tournament does, unless the manager picks another time.
  const tournamentDate = tournament?.tournamentDate;
  useEffect(() => {
    if (tournamentDate) {
      setKickOff((current) => current ?? dayjs.utc(tournamentDate).local());
    }
  }, [tournamentDate]);

  // The teams take their places in the fixture pattern in the order they are listed.
  const chosen = teams.filter((t) => selected.includes(t.teamId));
  // With two teams every match is the same pairing: nothing to reorder, and both play every match.
  const twoTeams = chosen.length === 2;

  // A count chosen for another number of teams may not be a whole set any more: fall back to as
  // many as fit rather than show an error the manager didn't cause.
  const countOptions = matchCountOptions(chosen.length);
  const effectiveCount = matchCount != null && countOptions.includes(matchCount) ? matchCount : null;

  // With a number of matches chosen, each lasts as long as the booking allows once the breaks are
  // taken out (90 minutes, 6 matches, 2-minute breaks: 13 minutes each). "As many as fit" keeps the
  // usual 15. A length the manager types wins until they pick another count.
  const fittedMatchMinutes =
    effectiveCount != null
      ? sessionMinutes != null
        ? fillMatchMinutes(sessionMinutes, effectiveCount, gapMinutes ?? 0)
        : null
      : WEEKLY_DEFAULTS.matchMinutes;
  const matchMinutes = typedMatchMinutes ? typedMatchMinutes.value : fittedMatchMinutes;

  const chooseMatchCount = (count: number | null) => {
    setMatchCount(count);
    setTypedMatchMinutes(null);
  };

  const plan = useMemo(() => {
    if (!kickOff) return { ok: false as const, error: "Choose when the session kicks off." };
    return planWeeklySession(
      chosen.length,
      kickOff.second(0).millisecond(0).toDate(),
      sessionMinutes ?? NaN,
      matchMinutes ?? NaN,
      gapMinutes ?? NaN,
      effectiveCount
    );
  }, [chosen.length, kickOff, sessionMinutes, matchMinutes, gapMinutes, effectiveCount]);

  // The order the manager dragged the matches into, as indexes into the planned matches. It holds
  // while the same teams play the same number of matches; changing either starts from the plan.
  const planKey = plan.ok ? `${chosen.map((t) => t.teamId).join(",")}:${plan.matches.length}` : "";
  const [ordering, setOrdering] = useState<{ key: string; order: number[] }>({ key: "", order: [] });
  const plannedOrder = plan.ok ? plan.matches.map((_, i) => i) : [];
  const order = ordering.key === planKey ? ordering.order : plannedOrder;
  const reordered = order.some((from, position) => from !== position);
  const shown = plan.ok ? reorderMatches(plan.matches, order) : [];
  const runs = twoTeams ? shown.map(() => []) : longRuns(shown);
  // Bib colours for the order shown: shown only, never saved.
  const kits = assignKits(shown.map((m) => ({ home: m.homeIndex, away: m.awayIndex })));

  const onDragEnd = ({ source, destination }: DropResult) => {
    if (!destination || destination.index === source.index) return;
    setOrdering({ key: planKey, order: moveItem(order, source.index, destination.index) });
  };

  const toggle = (teamId: number, on: boolean) =>
    setSelected((current) =>
      on ? [...current, teamId] : current.filter((id) => id !== teamId)
    );

  const submit = async () => {
    if (!plan.ok || !kickOff || sessionMinutes == null || matchMinutes == null || gapMinutes == null) {
      return;
    }
    try {
      const response = await setUpWeeklySession({
        tournamentId,
        teamIds: chosen.map((t) => t.teamId),
        // Picked in local time; the server stores UTC.
        startDate: kickOff.second(0).millisecond(0).utc().format("YYYY-MM-DDTHH:mm:ss"),
        sessionDurationMinutes: sessionMinutes,
        matchDurationMinutes: matchMinutes,
        matchGapMinutes: gapMinutes,
        matchCount: effectiveCount ?? undefined,
        replace: Boolean(existing),
        matches: reordered
          ? shown.map((m) => ({
              homeTeamId: chosen[m.homeIndex].teamId,
              awayTeamId: chosen[m.awayIndex].teamId,
            }))
          : undefined,
      }).unwrap();
      message.success(`${response.content?.matchCount ?? plan.matches.length} matches set up`);
      onDone();
    } catch {
      // The API layer has already shown why.
    }
  };

  // Plain render helpers, not components, so inputs keep their focus across renders.
  const stepHeading = (step: number, title: string, hint?: string) => (
    <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginBottom: 8 }}>
      <Text strong style={{ fontSize: 14 }}>
        {step}. {title}
      </Text>
      {hint && (
        <Text type="secondary" style={{ fontSize: 13 }}>
          {hint}
        </Text>
      )}
    </div>
  );

  const minutesInput = (
    title: string,
    value: number | null,
    onChange: (value: number | null) => void,
    min: number,
    max: number
  ) => (
    <div>
      <Text type="secondary" style={{ display: "block", fontSize: 13, marginBottom: 4 }}>
        {title}
      </Text>
      <InputNumber
        min={min}
        max={max}
        value={value}
        onChange={onChange}
        addonAfter="min"
        style={{ width: "100%" }}
      />
    </div>
  );

  // The home team sits right against "vs", the away team just after it.
  // Each side's bib colour sits on the outside, so the names meet at "vs".
  const teamCell = (index: number, alignEnd: boolean, kit: Kit) => {
    const name = chosen[index]?.teamName ?? "";
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: alignEnd ? "flex-end" : "flex-start",
          gap: 8,
          minWidth: 0,
        }}
      >
        {alignEnd && <KitBadge kit={kit} />}
        <Text strong ellipsis={{ tooltip: name }} style={{ fontSize: 14, minWidth: 0 }}>
          {name}
        </Text>
        {!alignEnd && <KitBadge kit={kit} />}
      </div>
    );
  };

  // Slots and matches are separate columns, so both keep one fixed height to stay level.
  const rowBox = (index: number): CSSProperties => ({
    boxSizing: "border-box",
    height: SCHEDULE_ROW_HEIGHT,
    borderTop: index === 0 ? "none" : `1px solid ${token.colorSplit}`,
  });

  const lastEnd = plan.ok ? plan.matches[plan.matches.length - 1].end : null;

  const createButton = (
    <Button
      type="primary"
      size="large"
      icon={<ThunderboltOutlined />}
      loading={saving}
      disabled={!plan.ok}
      onClick={existing ? undefined : submit}
    >
      {!plan.ok
        ? "Create matches"
        : existing
          ? `Replace with ${plan.matches.length} matches`
          : `Create ${plan.matches.length} matches`}
    </Button>
  );

  return (
    <Card
      style={{ marginBottom: 16 }}
      styles={{ body: { paddingTop: 16 } }}
      title={
        <span>
          <CalendarOutlined /> {existing ? "Change matches" : "Set up matches"}
          {tournament?.tournamentName ? ` of ${tournament.tournamentName}` : ""}
        </span>
      }
      extra={
        <Button type="link" onClick={onClose} style={{ paddingInline: 0 }}>
          {existing ? "Cancel" : "Build rounds manually instead"}
        </Button>
      }
    >
      <Text type="secondary" style={{ display: "block", fontSize: 14, marginBottom: 16 }}>
        Choose the teams and when the pitch is booked. The matches are ordered so every team plays the
        same number, and a points table keeps the standings.
      </Text>

      <Row gutter={[32, 24]}>
        <Col xs={24} lg={9}>
          {stepHeading(1, "Teams", "2 to 4 teams")}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
            {teams.map((t) => {
              const checked = selected.includes(t.teamId);
              return (
                <Checkbox
                  key={t.teamId}
                  checked={checked}
                  disabled={!checked && selected.length >= WEEKLY_MAX_TEAMS}
                  onChange={(e) => toggle(t.teamId, e.target.checked)}
                  style={{
                    margin: 0,
                    padding: "8px 10px",
                    alignItems: "center",
                    borderRadius: token.borderRadius,
                    border: `1px solid ${checked ? token.colorPrimaryBorder : token.colorBorderSecondary}`,
                    background: checked ? token.colorPrimaryBg : "transparent",
                  }}
                >
                  <Text ellipsis={{ tooltip: t.teamName }} style={{ fontSize: 14 }}>
                    {t.teamName}
                  </Text>
                </Checkbox>
              );
            })}
          </div>

          <div style={{ marginTop: 20 }}>
            {stepHeading(2, "Kick-off")}
            <DatePicker
              showTime={{ format: "h:mm A", minuteStep: 5 }}
              format="ddd, D MMM YYYY · h:mm A"
              value={kickOff}
              onChange={(value) => setKickOff(value)}
              allowClear={false}
              style={{ width: "100%" }}
            />
            {tournament?.venueName && (
              <Text type="secondary" style={{ display: "block", fontSize: 13, marginTop: 6 }}>
                <EnvironmentOutlined /> {tournament.venueName}
              </Text>
            )}
          </div>

          <div style={{ marginTop: 20 }}>
            {stepHeading(3, "Timing")}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12 }}>
              {minutesInput("Pitch booked", sessionMinutes, setSessionMinutes, 5, 600)}
              <div>
                <Text type="secondary" style={{ display: "block", fontSize: 13, marginBottom: 4 }}>
                  Matches
                </Text>
                <Select
                  value={effectiveCount ?? AS_MANY_AS_FIT}
                  onChange={(value: number) => chooseMatchCount(value === AS_MANY_AS_FIT ? null : value)}
                  disabled={chosen.length < 2}
                  style={{ width: "100%" }}
                  options={[
                    { value: AS_MANY_AS_FIT, label: "As many as fit" },
                    ...countOptions.map((count) => ({
                      value: count,
                      label: `${count} ${count === 1 ? "match" : "matches"}`,
                    })),
                  ]}
                />
              </div>
              {minutesInput("Each match", matchMinutes, (value) => setTypedMatchMinutes({ value }), 1, 180)}
              {minutesInput("Break", gapMinutes, setGapMinutes, 0, 120)}
            </div>
          </div>
        </Col>

        <Col xs={24} lg={15}>
          <div
            style={{
              display: "flex",
              alignItems: "baseline",
              justifyContent: "space-between",
              gap: 12,
              flexWrap: "wrap",
              marginBottom: 8,
            }}
          >
            <Text strong style={{ fontSize: 14 }}>
              Schedule
            </Text>
            {plan.ok && lastEnd && (
              <Text type="secondary" style={{ fontSize: 13 }}>
                {plan.matches.length} {plan.matches.length === 1 ? "match" : "matches"} ·{" "}
                {twoTeams ? "" : `${plan.matchesPerTeam} per team · `}
                {timeRange(plan.matches[0].start, lastEnd)}
              </Text>
            )}
          </div>

          {plan.ok && !twoTeams && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                marginBottom: 8,
              }}
            >
              <Text type="secondary" style={{ fontSize: 13 }}>
                <HolderOutlined /> Drag a match up or down; it takes the time of the slot it lands in.
              </Text>
              {reordered && (
                <Button
                  type="link"
                  size="small"
                  icon={<UndoOutlined />}
                  style={{ paddingInline: 0 }}
                  onClick={() => setOrdering({ key: "", order: [] })}
                >
                  Planned order
                </Button>
              )}
            </div>
          )}

          {plan.ok ? (
            // The time slots stay put on the left; only the matches move between them.
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "auto minmax(0, 1fr)",
                border: `1px solid ${token.colorBorderSecondary}`,
                borderRadius: token.borderRadiusLG,
                overflow: "hidden",
              }}
            >
              <div style={{ borderRight: `1px solid ${token.colorSplit}` }}>
                {plan.matches.map((slot, i) => (
                  <div
                    key={slot.order}
                    style={{
                      ...rowBox(i),
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      padding: "0 16px",
                      background: token.colorFillQuaternary,
                    }}
                  >
                    <Text type="secondary" style={{ width: 14, fontSize: 13, textAlign: "right" }}>
                      {slot.order}
                    </Text>
                    <Text style={{ fontSize: 14, whiteSpace: "nowrap" }}>{timeRange(slot.start, slot.end)}</Text>
                  </div>
                ))}
              </div>

              <DragDropContext onDragEnd={onDragEnd}>
                <Droppable droppableId="weekly-schedule">
                  {(dropProvided) => (
                    <div ref={dropProvided.innerRef} {...dropProvided.droppableProps}>
                      {shown.map((m, i) => (
                        <Draggable
                          key={order[i]}
                          draggableId={`weekly-match-${order[i]}`}
                          index={i}
                          isDragDisabled={twoTeams}
                        >
                          {(dragProvided, snapshot) => (
                            <div
                              ref={dragProvided.innerRef}
                              {...dragProvided.draggableProps}
                              {...dragProvided.dragHandleProps}
                              aria-label={`Match ${i + 1}: ${chosen[m.homeIndex]?.teamName} vs ${chosen[m.awayIndex]?.teamName}.${twoTeams ? "" : " Drag to change its slot."}`}
                              style={{
                                ...rowBox(snapshot.isDragging ? 0 : i),
                                display: "grid",
                                gridTemplateColumns: "minmax(0, 1fr) 28px minmax(0, 1fr) 16px",
                                alignItems: "center",
                                gap: 12,
                                padding: "0 16px",
                                cursor: twoTeams ? "default" : snapshot.isDragging ? "grabbing" : "grab",
                                background: snapshot.isDragging ? token.colorBgElevated : token.colorBgContainer,
                                boxShadow: snapshot.isDragging ? token.boxShadowSecondary : "none",
                                borderRadius: snapshot.isDragging ? token.borderRadius : 0,
                                ...dragProvided.draggableProps.style,
                              }}
                            >
                              {teamCell(m.homeIndex, true, kits[i].home)}
                              <Text type="secondary" style={{ fontSize: 13, textAlign: "center" }}>
                                vs
                              </Text>
                              {teamCell(m.awayIndex, false, kits[i].away)}
                              {runs[i].length > 0 ? (
                                <Tooltip
                                  title={`${runs[i].map((team) => chosen[team]?.teamName).join(" and ")} ${
                                    runs[i].length > 1 ? "play" : "plays"
                                  } three or more in a row here.`}
                                >
                                  <WarningOutlined style={{ color: token.colorWarning }} />
                                </Tooltip>
                              ) : (
                                <span />
                              )}
                            </div>
                          )}
                        </Draggable>
                      ))}
                      {dropProvided.placeholder}
                    </div>
                  )}
                </Droppable>
              </DragDropContext>
            </div>
          ) : (
            <Alert type="warning" showIcon message={plan.error} />
          )}

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16,
              flexWrap: "wrap",
              marginTop: 16,
            }}
          >
            <Text type="secondary" style={{ fontSize: 13 }}>
              {plan.ok &&
                (plan.unusedMinutes > 0
                  ? `${plan.unusedMinutes} of the ${sessionMinutes} booked minutes are left over at the end.`
                  : `The matches fill the ${sessionMinutes} booked minutes.`)}
            </Text>
            {existing && plan.ok ? (
              <Popconfirm
                title="Replace the current matches?"
                description={`The ${existing.matchCount} matches set up now are deleted and these ${plan.matches.length} take their place.`}
                okText="Replace"
                onConfirm={submit}
              >
                {createButton}
              </Popconfirm>
            ) : (
              createButton
            )}
          </div>
        </Col>
      </Row>
    </Card>
  );
}
