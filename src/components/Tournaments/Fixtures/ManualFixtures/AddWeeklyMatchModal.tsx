import { useEffect, useMemo, useState } from "react";
import { Button, DatePicker, InputNumber, Modal, Select, Typography, message } from "antd";
import { SwapOutlined } from "@ant-design/icons";
import dayjs, { Dayjs } from "dayjs";
import utc from "dayjs/plugin/utc";
import { useAddWeeklyMatchMutation } from "../../../../state/features/manualFixtures/manualFixturesSlice";
import { useGetFixturesQuery } from "../../../../state/features/fixtures/fixturesSlice";
import { MatchStatus } from "../../../../state/features/fixtures/fixtureTypes";
import { WEEKLY_DEFAULTS } from "../../../../utils/weeklySchedule";

dayjs.extend(utc);

const { Text } = Typography;

interface AddWeeklyMatchModalProps {
  tournamentId: number;
  /** The session's teams. */
  teams: Array<{ teamId: number; teamName: string }>;
  open: boolean;
  onClose: () => void;
}

/**
 * One more match for a weekly session already set up: any two of its teams, by default a short
 * break after the last match and as long. It joins the session's league, so it counts in the table.
 */
export default function AddWeeklyMatchModal({ tournamentId, teams, open, onClose }: AddWeeklyMatchModalProps) {
  const [addWeeklyMatch, { isLoading: saving }] = useAddWeeklyMatchMutation();
  const { data: fixturesData } = useGetFixturesQuery({ tournamentId }, { skip: !open });

  // What the session has so far: matches per team (cancelled ones never happen) and when the last
  // one ends, which is when another would naturally kick off.
  const session = useMemo(() => {
    const fixtures = (fixturesData?.content ?? []).filter((f) => f.matchStatus !== MatchStatus.CANCELLED);
    const played = new Map<number, number>();
    fixtures.forEach((f) => {
      played.set(f.homeTeamId, (played.get(f.homeTeamId) ?? 0) + 1);
      played.set(f.awayTeamId, (played.get(f.awayTeamId) ?? 0) + 1);
    });
    const last = fixtures.reduce<{ end: Dayjs; minutes: number } | null>((latest, f) => {
      const minutes = f.matchDurationMinutes ?? WEEKLY_DEFAULTS.matchMinutes;
      const end = dayjs.utc(f.matchDate).local().add(minutes, "minute");
      return !latest || end.isAfter(latest.end) ? { end, minutes } : latest;
    }, null);
    return { played, last, loaded: Boolean(fixturesData) };
  }, [fixturesData]);

  const countOf = (teamId: number | null) => (teamId == null ? 0 : session.played.get(teamId) ?? 0);

  const [homeTeamId, setHomeTeamId] = useState<number | null>(null);
  const [awayTeamId, setAwayTeamId] = useState<number | null>(null);
  const [kickOff, setKickOff] = useState<Dayjs | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);

  // Each time the form opens, suggest the two teams with the fewest matches, kicking off a break
  // after the last match ends and lasting as long.
  useEffect(() => {
    if (!open || !session.loaded) return;
    const fewestFirst = [...teams].sort((a, b) => countOf(a.teamId) - countOf(b.teamId));
    setHomeTeamId(fewestFirst[0]?.teamId ?? null);
    setAwayTeamId(fewestFirst[1]?.teamId ?? null);
    setKickOff(
      session.last?.end.add(WEEKLY_DEFAULTS.gapMinutes, "minute") ?? dayjs().second(0).millisecond(0)
    );
    setMinutes(session.last?.minutes ?? WEEKLY_DEFAULTS.matchMinutes);
    // Only on opening (and once the matches have loaded): later edits are the manager's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, session.loaded]);

  const sameTeam = homeTeamId != null && homeTeamId === awayTeamId;
  const ready = homeTeamId != null && awayTeamId != null && !sameTeam && kickOff != null && minutes != null;

  const teamOptions = teams.map((t) => {
    const count = countOf(t.teamId);
    return { value: t.teamId, label: `${t.teamName} · ${count} ${count === 1 ? "match" : "matches"}` };
  });

  // How the counts stand once this match is added, so uneven play is a choice, not a surprise.
  const afterwards = teams
    .map((t) => {
      const count = countOf(t.teamId) + (t.teamId === homeTeamId || t.teamId === awayTeamId ? 1 : 0);
      return `${t.teamName} ${count}`;
    })
    .join(" · ");

  const submit = async () => {
    if (!ready) return;
    try {
      await addWeeklyMatch({
        tournamentId,
        homeTeamId,
        awayTeamId,
        // Picked in local time; the server stores UTC.
        startDate: kickOff.second(0).millisecond(0).utc().format("YYYY-MM-DDTHH:mm:ss"),
        matchDurationMinutes: minutes,
      }).unwrap();
      message.success("Match added to the session");
      onClose();
    } catch {
      // The API layer has already shown why.
    }
  };

  const label = (text: string) => (
    <Text type="secondary" style={{ display: "block", fontSize: 13, marginBottom: 4 }}>
      {text}
    </Text>
  );

  return (
    <Modal
      title="Add a match"
      open={open}
      onCancel={onClose}
      onOk={submit}
      okText="Add match"
      okButtonProps={{ disabled: !ready, loading: saving }}
      width={520}
    >
      <Text type="secondary" style={{ display: "block", fontSize: 14, marginBottom: 16 }}>
        By default it starts {WEEKLY_DEFAULTS.gapMinutes} minutes after the last match ends. Its result counts in
        the points table.
      </Text>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto minmax(0, 1fr)", gap: 8, alignItems: "end" }}>
        <div>
          {label("Home")}
          <Select value={homeTeamId} onChange={setHomeTeamId} options={teamOptions} style={{ width: "100%" }} />
        </div>
        <Button
          icon={<SwapOutlined />}
          aria-label="Swap home and away"
          onClick={() => {
            setHomeTeamId(awayTeamId);
            setAwayTeamId(homeTeamId);
          }}
        />
        <div>
          {label("Away")}
          <Select value={awayTeamId} onChange={setAwayTeamId} options={teamOptions} style={{ width: "100%" }} />
        </div>
      </div>
      {sameTeam && (
        <Text type="danger" style={{ display: "block", fontSize: 13, marginTop: 6 }}>
          Pick two different teams.
        </Text>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 2fr) minmax(0, 1fr)", gap: 8, marginTop: 16 }}>
        <div>
          {label("Kick-off")}
          <DatePicker
            showTime={{ format: "h:mm A", minuteStep: 5 }}
            format="ddd, D MMM · h:mm A"
            value={kickOff}
            onChange={(value) => setKickOff(value)}
            allowClear={false}
            style={{ width: "100%" }}
          />
        </div>
        <div>
          {label("Match length")}
          <InputNumber min={1} max={180} value={minutes} onChange={setMinutes} addonAfter="min" style={{ width: "100%" }} />
        </div>
      </div>

      {!sameTeam && homeTeamId != null && awayTeamId != null && (
        <Text type="secondary" style={{ display: "block", fontSize: 13, marginTop: 16 }}>
          Matches per team afterwards: {afterwards}
        </Text>
      )}
    </Modal>
  );
}
