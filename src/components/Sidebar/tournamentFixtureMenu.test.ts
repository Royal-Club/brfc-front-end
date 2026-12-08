import { IFixture } from "../../state/features/fixtures/fixtureTypes";
import { orderFixturesForDesk, parseTournamentPageKey, tournamentTag } from "./tournamentFixtureMenu";
import type { ManagedTournament } from "./useManagedTournamentFixtures";

const fixture = (id: number, matchStatus: string, extra: Partial<IFixture> = {}): IFixture => ({
  id,
  tournamentId: 1,
  tournamentName: "Winter Cup",
  homeTeamId: 10,
  homeTeamName: "Lions",
  awayTeamId: 20,
  awayTeamName: "Tigers",
  venueId: null,
  venueName: null,
  matchDate: "2026-12-12T12:00:00",
  matchStatus,
  homeTeamScore: 0,
  awayTeamScore: 0,
  matchOrder: id,
  round: 1,
  groupName: null,
  startedAt: null,
  completedAt: null,
  ...extra,
});

describe("orderFixturesForDesk", () => {
  it("puts live matches first, then paused, then upcoming, then finished, and drops cancelled", () => {
    const ordered = orderFixturesForDesk([
      fixture(1, "COMPLETED", { completedAt: "2026-12-12T11:00:00" }),
      fixture(2, "SCHEDULED"),
      fixture(3, "CANCELLED"),
      fixture(4, "PAUSED"),
      fixture(5, "ONGOING"),
    ]);
    expect(ordered.map((f) => f.id)).toEqual([5, 4, 2, 1]);
  });

  it("orders upcoming matches by kick-off, then by their order in the round", () => {
    const ordered = orderFixturesForDesk([
      fixture(1, "SCHEDULED", { matchDate: "2026-12-12T14:00:00", matchOrder: 1 }),
      fixture(2, "SCHEDULED", { matchDate: "2026-12-12T13:00:00", matchOrder: 3 }),
      fixture(3, "SCHEDULED", { matchDate: "2026-12-12T13:00:00", matchOrder: 2 }),
    ]);
    expect(ordered.map((f) => f.id)).toEqual([3, 2, 1]);
  });

  it("lists the most recently finished match first", () => {
    const ordered = orderFixturesForDesk([
      fixture(1, "COMPLETED", { completedAt: "2026-12-12T12:00:00" }),
      fixture(2, "COMPLETED", { completedAt: "2026-12-12T13:30:00" }),
    ]);
    expect(ordered.map((f) => f.id)).toEqual([2, 1]);
  });

  it("leaves the list it was given untouched", () => {
    const given = [fixture(1, "COMPLETED"), fixture(2, "ONGOING")];
    orderFixturesForDesk(given);
    expect(given.map((f) => f.id)).toEqual([1, 2]);
  });
});

describe("parseTournamentPageKey", () => {
  it("reads the tournament and tab from a tournament-page row", () => {
    expect(parseTournamentPageKey("tournament-page:42:fixtures")).toEqual({ tournamentId: 42, tab: "fixtures" });
  });

  it("ignores ordinary routes", () => {
    expect(parseTournamentPageKey("/fixtures/42")).toBeNull();
  });
});

describe("tournamentTag", () => {
  const managed = (fixtures: IFixture[] | undefined, extra: Partial<ManagedTournament> = {}): ManagedTournament => ({
    tournament: { id: 1, name: "Winter Cup", tournamentDate: "2099-01-01T12:00:00", venueName: "", activeStatus: true },
    status: "UPCOMING",
    inPlay: false,
    fixtures,
    failed: false,
    ...extra,
  });

  it("counts the matches being played", () => {
    const tag = tournamentTag(managed([fixture(1, "ONGOING"), fixture(2, "ONGOING"), fixture(3, "SCHEDULED")], {
      status: "ONGOING",
      inPlay: true,
    }));
    expect(tag).toMatchObject({ text: "2 LIVE", tone: "live" });
  });

  it("shows how many are played between matches on the day, leaving cancelled ones out", () => {
    const tag = tournamentTag(managed([fixture(1, "COMPLETED"), fixture(2, "SCHEDULED"), fixture(3, "CANCELLED")], {
      inPlay: true,
    }));
    expect(tag).toMatchObject({ text: "1/2", tone: "next" });
  });

  it("says when a tournament not yet under way is played", () => {
    const tag = tournamentTag(managed([fixture(1, "SCHEDULED")]));
    expect(tag?.text).toMatch(/^In /);
  });
});
