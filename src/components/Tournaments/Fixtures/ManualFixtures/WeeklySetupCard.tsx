import { CSSProperties, ReactNode, useEffect, useMemo, useState } from "react";
import { Alert, Button, ConfigProvider, DatePicker, InputNumber, Popconfirm, Select, Tooltip, message } from "antd";
import {
  CalendarOutlined,
  CheckCircleFilled,
  ClockCircleOutlined,
  CloseOutlined,
  EnvironmentOutlined,
  HolderOutlined,
  ThunderboltOutlined,
  ToolOutlined,
  UndoOutlined,
  WarningOutlined,
} from "@ant-design/icons";
import { DragDropContext, Draggable, DropResult, Droppable } from "react-beautiful-dnd";
import dayjs, { Dayjs } from "dayjs";
import utc from "dayjs/plugin/utc";
import { useSetUpWeeklySessionMutation } from "../../../../state/features/manualFixtures/manualFixturesSlice";
import { useGetTournamentSummaryQuery } from "../../../../state/features/tournaments/tournamentsSlice";
import { PANEL_THEME } from "../../../../theme/panelTheme";
import { initialsOf, teamColor } from "../../squadUtils";
import KitBadge from "../KitBadge";
import {
  WEEKLY_DEFAULTS,
  WEEKLY_MAX_TEAMS,
  Kit,
  PlannedWeeklyMatch,
  assignKits,
  fillMatchMinutes,
  longRuns,
  matchCountOptions,
  moveItem,
  planWeeklySession,
  reorderMatches,
} from "../../../../utils/weeklySchedule";
import "./weeklySetup.css";

dayjs.extend(utc);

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

/** A slot's two ends: "6:30" and "6:43 PM", or "11:45 AM" and "12:00 PM" when it crosses noon. */
function timeParts(start: Date, end: Date): { from: string; to: string } {
  const from = dayjs(start);
  const to = dayjs(end);
  const sameHalf = from.format("A") === to.format("A");
  return { from: from.format(sameHalf ? "h:mm" : "h:mm A"), to: to.format("h:mm A") };
}

/** "6:30 – 6:43 PM", or "11:45 AM – 12:00 PM" when the match crosses noon. */
function timeRange(start: Date, end: Date): string {
  const { from, to } = timeParts(start, end);
  return `${from} – ${to}`;
}

function minutesBetween(startUtc: string | null, endUtc: string | null): number | null {
  if (!startUtc || !endUtc) return null;
  const minutes = dayjs.utc(endUtc).diff(dayjs.utc(startUtc), "minute");
  return minutes > 0 ? minutes : null;
}

/**
 * The booked time as a bar: each match a gold block where it falls, the breaks the gaps between
 * them, and whatever is left over hatched at the end.
 */
function SessionBar({ slots, minutes }: { slots: PlannedWeeklyMatch[]; minutes: number }) {
  const start = slots[0].start;
  const bookedEnd = dayjs(start).add(minutes, "minute");
  const at = (d: Date) => Math.min(100, Math.max(0, ((d.getTime() - start.getTime()) / 60_000 / minutes) * 100));
  const used = at(slots[slots.length - 1].end);
  return (
    <div className="ws-bar">
      <div className="ws-bar__track" aria-hidden>
        {slots.map((s) => (
          <span
            key={s.order}
            className="ws-bar__match"
            style={{ left: `${at(s.start)}%`, width: `${at(s.end) - at(s.start)}%` }}
            title={`Match ${s.order} · ${timeRange(s.start, s.end)}`}
          />
        ))}
        {used < 100 && <span className="ws-bar__spare" style={{ left: `${used}%`, width: `${100 - used}%` }} />}
      </div>
      <div className="ws-bar__scale" aria-hidden>
        <span>{dayjs(start).format("h:mm A")}</span>
        <span>Pitch booked until {bookedEnd.format("h:mm A")}</span>
      </div>
    </div>
  );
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
  const stepHead = (step: ReactNode, title: string, aside?: ReactNode) => (
    <div className="ws-step__head">
      <span className="ws-step__num" aria-hidden>
        {step}
      </span>
      <h3 className="ws-step__title">{title}</h3>
      {aside && <span className="ws-step__aside">{aside}</span>}
    </div>
  );

  const field = (label: string, control: ReactNode) => (
    <label className="ws-field">
      <span className="ws-field__label">{label}</span>
      {control}
    </label>
  );

  const minutesInput = (
    value: number | null,
    onChange: (value: number | null) => void,
    min: number,
    max: number
  ) => <InputNumber min={min} max={max} value={value} onChange={onChange} suffix="min" style={{ width: "100%" }} />;

  // The home team sits right against "vs", the away team just after it.
  // Each side's bib colour sits on the outside, so the names meet at "vs".
  const side = (index: number, home: boolean, kit: Kit) => {
    const name = chosen[index]?.teamName ?? "";
    return (
      <span className={`ws-side ws-side--${home ? "home" : "away"}`}>
        {home && <KitBadge kit={kit} />}
        <span className="ws-side__name" title={name}>
          {name}
        </span>
        {!home && <KitBadge kit={kit} />}
      </span>
    );
  };

  const lastEnd = plan.ok ? plan.matches[plan.matches.length - 1].end : null;

  const createButton = (
    <Button
      type="primary"
      size="large"
      className="ws-create"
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

  const tournamentName = tournament?.name || tournament?.tournamentName;

  return (
    <ConfigProvider theme={PANEL_THEME}>
      <section className="ws" aria-labelledby="ws-title">
        <header className="ws-head">
          <span className="ws-head__badge" aria-hidden>
            <CalendarOutlined />
          </span>
          <div className="ws-head__text">
            <span className="ws-head__kicker">
              Weekly session{tournamentName ? ` · ${tournamentName}` : ""}
            </span>
            <h2 id="ws-title" className="ws-head__title">
              {existing ? "Change matches" : "Set up matches"}
            </h2>
            <p className="ws-head__lede">
              Choose the teams and when the pitch is booked. The matches are ordered so every team plays the
              same number, and a points table keeps the standings.
            </p>
          </div>
          <Button className="ws-head__alt" icon={existing ? <CloseOutlined /> : <ToolOutlined />} onClick={onClose}>
            {existing ? "Cancel" : "Build rounds manually instead"}
          </Button>
        </header>

        <div className="ws-body">
          <div className="ws-setup">
            <section className="ws-step" aria-label="Teams">
              {stepHead(1, "Teams", `${chosen.length} picked · 2 to 4`)}
              <div className="ws-teams">
                {teams.map((t) => {
                  const checked = selected.includes(t.teamId);
                  const disabled = !checked && selected.length >= WEEKLY_MAX_TEAMS;
                  return (
                    <label
                      key={t.teamId}
                      className={`ws-team${checked ? " is-on" : ""}${disabled ? " is-disabled" : ""}`}
                    >
                      <input
                        type="checkbox"
                        className="ws-team__input"
                        checked={checked}
                        disabled={disabled}
                        onChange={(e) => toggle(t.teamId, e.target.checked)}
                      />
                      <span
                        className="ws-team__crest"
                        style={{ "--team": teamColor(t.teamId) } as CSSProperties}
                        aria-hidden
                      >
                        {initialsOf(t.teamName)}
                      </span>
                      <span className="ws-team__name" title={t.teamName}>
                        {t.teamName}
                      </span>
                      <CheckCircleFilled className="ws-team__tick" aria-hidden />
                    </label>
                  );
                })}
              </div>
            </section>

            <section className="ws-step" aria-label="Kick-off">
              {stepHead(2, "Kick-off")}
              <DatePicker
                showTime={{ format: "h:mm A", minuteStep: 5 }}
                format="ddd, D MMM YYYY · h:mm A"
                value={kickOff}
                onChange={(value) => setKickOff(value)}
                allowClear={false}
                aria-label="Kick-off"
                style={{ width: "100%" }}
              />
              {tournament?.venueName && (
                <span className="ws-venue">
                  <EnvironmentOutlined /> {tournament.venueName}
                </span>
              )}
            </section>

            <section className="ws-step" aria-label="Timing">
              {stepHead(3, "Timing")}
              <div className="ws-fields">
                {field("Pitch booked", minutesInput(sessionMinutes, setSessionMinutes, 5, 600))}
                {field(
                  "Matches",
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
                )}
                {field("Each match", minutesInput(matchMinutes, (value) => setTypedMatchMinutes({ value }), 1, 180))}
                {field("Break", minutesInput(gapMinutes, setGapMinutes, 0, 120))}
              </div>
            </section>
          </div>

          <section className="ws-step ws-plan" aria-label="Schedule">
            <div className="ws-plan__head">
              {stepHead(<ClockCircleOutlined />, "Schedule")}
              {plan.ok && lastEnd && (
                <ul className="ws-chips" aria-label="Schedule summary">
                  <li>
                    <b>{plan.matches.length}</b> {plan.matches.length === 1 ? "match" : "matches"}
                  </li>
                  {!twoTeams && (
                    <li>
                      <b>{plan.matchesPerTeam}</b> per team
                    </li>
                  )}
                  <li>
                    <b>{timeRange(plan.matches[0].start, lastEnd)}</b>
                  </li>
                </ul>
              )}
            </div>

            {plan.ok && sessionMinutes != null && <SessionBar slots={plan.matches} minutes={sessionMinutes} />}

            {plan.ok && !twoTeams && (
              <div className="ws-hint">
                <span>
                  <HolderOutlined /> Drag a match up or down; it takes the time of the slot it lands in.
                </span>
                {reordered && (
                  <Button
                    type="link"
                    size="small"
                    icon={<UndoOutlined />}
                    className="ws-hint__undo"
                    onClick={() => setOrdering({ key: "", order: [] })}
                  >
                    Planned order
                  </Button>
                )}
              </div>
            )}

            {plan.ok ? (
              // The time slots stay put on the left; only the matches move between them.
              <div className="ws-sched">
                <ol className="ws-slots" aria-label="Time slots">
                  {plan.matches.map((slot) => {
                    const { from, to } = timeParts(slot.start, slot.end);
                    return (
                      <li key={slot.order} className="ws-slot">
                        <span className="ws-slot__num">{slot.order}</span>
                        <span className="ws-slot__time">
                          <b>{from}</b>
                          <span className="ws-slot__to">– {to}</span>
                        </span>
                      </li>
                    );
                  })}
                </ol>

                <DragDropContext onDragEnd={onDragEnd}>
                  <Droppable droppableId="weekly-schedule">
                    {(dropProvided) => (
                      <div className="ws-matches" ref={dropProvided.innerRef} {...dropProvided.droppableProps}>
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
                                className={`ws-match${snapshot.isDragging ? " is-dragging" : ""}${twoTeams ? " is-fixed" : ""}`}
                                style={dragProvided.draggableProps.style}
                              >
                                {side(m.homeIndex, true, kits[i].home)}
                                <span className="ws-vs" aria-hidden>
                                  vs
                                </span>
                                {side(m.awayIndex, false, kits[i].away)}
                                <span className="ws-match__flag">
                                  {runs[i].length > 0 && (
                                    <Tooltip
                                      title={`${runs[i].map((team) => chosen[team]?.teamName).join(" and ")} ${
                                        runs[i].length > 1 ? "play" : "plays"
                                      } three or more in a row here.`}
                                    >
                                      <WarningOutlined />
                                    </Tooltip>
                                  )}
                                </span>
                                {!twoTeams && <HolderOutlined className="ws-match__grip" aria-hidden />}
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

            <footer className="ws-foot">
              <span className="ws-foot__note">
                {plan.ok &&
                  (plan.unusedMinutes > 0
                    ? `${plan.unusedMinutes} of the ${sessionMinutes} booked minutes are left over at the end.`
                    : `The matches fill the ${sessionMinutes} booked minutes.`)}
              </span>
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
            </footer>
          </section>
        </div>
      </section>
    </ConfigProvider>
  );
}
