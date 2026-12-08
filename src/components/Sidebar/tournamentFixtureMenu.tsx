import { CalendarOutlined, ThunderboltOutlined } from "@ant-design/icons";
import type { MenuProps } from "antd";
import React from "react";
import { IFixture, MatchStatus } from "../../state/features/fixtures/fixtureTypes";
import { formatPenalties, hasPenaltyShootout } from "../../utils/matchResult";
import { formatRelativeDay, getMatchDateParts, serverTime } from "../../utils/matchTime";
import type { ManagedTournament } from "./useManagedTournamentFixtures";

type MenuItem = Required<MenuProps>["items"][number];

/** Live first, then what kicks off next, then what is done. Cancelled matches are left out. */
const STATUS_RANK: Record<string, number> = {
  [MatchStatus.ONGOING]: 0,
  [MatchStatus.PAUSED]: 1,
  [MatchStatus.SCHEDULED]: 2,
  [MatchStatus.COMPLETED]: 3,
};

const rankOf = (f: IFixture) => STATUS_RANK[String(f.matchStatus).toUpperCase()] ?? 4;
const timeOf = (raw?: string | null) => {
  const t = serverTime(raw);
  return Number.isNaN(t) ? Number.MAX_SAFE_INTEGER : t;
};

export function orderFixturesForDesk(fixtures: IFixture[]): IFixture[] {
  return fixtures
    .filter((f) => String(f.matchStatus).toUpperCase() !== MatchStatus.CANCELLED)
    .sort((a, b) => {
      const byStatus = rankOf(a) - rankOf(b);
      if (byStatus !== 0) return byStatus;
      const status = String(a.matchStatus).toUpperCase();
      // The match just finished is the likeliest one to need a correction.
      if (status === MatchStatus.COMPLETED) return timeOf(b.completedAt) - timeOf(a.completedAt);
      if (status === MatchStatus.SCHEDULED) {
        const byKickOff = timeOf(a.matchDate) - timeOf(b.matchDate);
        if (byKickOff !== 0) return byKickOff;
      }
      return (a.matchOrder ?? 0) - (b.matchOrder ?? 0);
    });
}

export type Tag = { text: string; tone: "live" | "paused" | "next" | "done"; spoken: string };

function tagOf(f: IFixture): Tag {
  switch (String(f.matchStatus).toUpperCase()) {
    case MatchStatus.ONGOING:
      return { text: "LIVE", tone: "live", spoken: "live" };
    case MatchStatus.PAUSED:
      return { text: "PAUSED", tone: "paused", spoken: "paused" };
    case MatchStatus.COMPLETED:
      return hasPenaltyShootout(f)
        ? { text: "PENS", tone: "done", spoken: `finished, ${formatPenalties(f)}` }
        : { text: "FT", tone: "done", spoken: "finished" };
    default: {
      // Kick-off: the time on the day itself, otherwise the date.
      const parts = getMatchDateParts(f.matchDate);
      if (!parts) return { text: "TBD", tone: "next", spoken: "kick-off not set" };
      const today = formatRelativeDay(f.matchDate) === "Today";
      const text = today ? parts.time : `${parts.day} ${parts.month}`;
      return { text, tone: "next", spoken: `kicks off ${parts.weekday} ${parts.day} ${parts.month}, ${parts.time}` };
    }
  }
}

const hasStarted = (f: IFixture) => rankOf(f) !== STATUS_RANK[MatchStatus.SCHEDULED];

function FixtureRow({ fixture }: { fixture: IFixture }) {
  const tag = tagOf(fixture);
  const home = fixture.homeTeamName || "TBD";
  const away = fixture.awayTeamName || "TBD";
  const middle = hasStarted(fixture)
    ? `${fixture.homeTeamScore ?? 0}–${fixture.awayTeamScore ?? 0}`
    : "v";
  const title = hasStarted(fixture)
    ? `${home} ${middle} ${away}, ${tag.spoken}`
    : `${home} v ${away}, ${tag.spoken}`;

  return (
    <span className="brfc-fx" title={title}>
      <span className="brfc-fx__teams">
        <span className="brfc-fx__team">{home}</span>
        <span className={hasStarted(fixture) ? "brfc-fx__score" : "brfc-fx__vs"}>{middle}</span>
        <span className="brfc-fx__team">{away}</span>
      </span>
      <span className={`brfc-fx__tag brfc-fx__tag--${tag.tone}`}>{tag.text}</span>
    </span>
  );
}

/** Live now; otherwise, once under way, how many are played; before that, when it is. */
export function tournamentTag(managed: ManagedTournament): Tag | null {
  const fixtures = (managed.fixtures ?? []).filter(
    (f) => String(f.matchStatus).toUpperCase() !== MatchStatus.CANCELLED,
  );
  const statusIs = (f: IFixture, status: MatchStatus) => String(f.matchStatus).toUpperCase() === status;

  const live = fixtures.filter((f) => statusIs(f, MatchStatus.ONGOING)).length;
  if (live > 0) return { text: live > 1 ? `${live} LIVE` : "LIVE", tone: "live", spoken: `${live} live` };

  const played = fixtures.filter((f) => statusIs(f, MatchStatus.COMPLETED)).length;
  if (managed.inPlay && fixtures.length > 0) {
    return { text: `${played}/${fixtures.length}`, tone: "next", spoken: `${played} of ${fixtures.length} played` };
  }

  const when = formatRelativeDay(managed.tournament.tournamentDate);
  return when ? { text: when, tone: "next", spoken: when.toLowerCase() } : null;
}

function TournamentTitle({ managed }: { managed: ManagedTournament }) {
  const name = managed.tournament.name;
  const tag = tournamentTag(managed);

  return (
    <span className="brfc-fx brfc-fx--tournament" title={tag ? `${name}, ${tag.spoken}` : name}>
      <span className="brfc-fx__name">{name}</span>
      {tag && <span className={`brfc-fx__tag brfc-fx__tag--${tag.tone}`}>{tag.text}</span>}
    </span>
  );
}

/** Submenu key of a tournament, so the sidebar can open it. */
export const tournamentSubmenuKey = (tournamentId: number) => `fixtures-of-${tournamentId}`;

/** A row that opens the tournament's own page on a given tab, rather than a route of its own. */
const TOURNAMENT_PAGE_PREFIX = "tournament-page:";
const tournamentPageKey = (tournamentId: number, tab: "fixtures" | "team-building") =>
  `${TOURNAMENT_PAGE_PREFIX}${tournamentId}:${tab}`;

export function parseTournamentPageKey(key: string): { tournamentId: number; tab: string } | null {
  if (!key.startsWith(TOURNAMENT_PAGE_PREFIX)) return null;
  const [id, tab] = key.slice(TOURNAMENT_PAGE_PREFIX.length).split(":");
  const tournamentId = Number(id);
  return Number.isFinite(tournamentId) && tab ? { tournamentId, tab } : null;
}

/** The match's own page, where it is started, scored and completed. */
export const fixtureRouteKey = (matchId: number) => `/fixtures/${matchId}`;

/** One submenu per tournament: its matches, then a way into its fixtures tab. */
export function buildTournamentFixtureItems(managed: ManagedTournament[]): MenuItem[] {
  return managed.map((m) => {
    const id = m.tournament.id;
    let children: MenuItem[];

    if (m.failed && !m.fixtures) {
      children = [{ key: `fixtures-error-${id}`, label: "Couldn't load fixtures", disabled: true }];
    } else if (!m.fixtures) {
      children = [{ key: `fixtures-loading-${id}`, label: "Loading fixtures…", disabled: true }];
    } else {
      const ordered = orderFixturesForDesk(m.fixtures);
      children =
        ordered.length === 0
          ? [{ key: tournamentPageKey(id, "team-building"), label: "No fixtures yet · set up" }]
          : [
              ...ordered.map((f) => ({ key: fixtureRouteKey(f.id), label: <FixtureRow fixture={f} /> })),
              { key: tournamentPageKey(id, "fixtures"), label: "All fixtures & rounds", className: "brfc-fx-more" },
            ];
    }

    return {
      key: tournamentSubmenuKey(id),
      icon: m.inPlay ? <ThunderboltOutlined /> : <CalendarOutlined />,
      label: <TournamentTitle managed={m} />,
      children,
    } as MenuItem;
  });
}
