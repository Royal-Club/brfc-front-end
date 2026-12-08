import {
  assignKits,
  fillMatchMinutes,
  inPlayOrder,
  kitsByMatch,
  longRuns,
  matchCountOptions,
  moveItem,
  planWeeklySession,
  PlannedWeeklyMatch,
  reorderMatches,
  WEEKLY_DEFAULTS,
} from "./weeklySchedule";

// Same cases as WeeklyFixturePlannerTest on the server, so the preview and what is saved agree.
const KICK_OFF = new Date(Date.UTC(2026, 11, 9, 12, 30));
const TEAMS = "ABCD";
const MINUTE = 60_000;

const fixtures = (matches: PlannedWeeklyMatch[]) =>
  matches.map((m) => `${TEAMS[m.homeIndex]}-${TEAMS[m.awayIndex]}`);

const plan = (teams: number, session: number, match: number, gap: number) => {
  const result = planWeeklySession(teams, KICK_OFF, session, match, gap);
  if (!result.ok) throw new Error(result.error);
  return result;
};

describe("planWeeklySession", () => {
  it("has 3 teams play each pair twice in the agreed order, four matches each", () => {
    const result = plan(3, 90, 15, 0);
    expect(fixtures(result.matches)).toEqual(["A-B", "B-C", "C-A", "A-B", "B-C", "C-A"]);
    expect(result.matchesPerTeam).toBe(4);
  });

  it("has 4 teams play each pair once in the agreed order, three matches each", () => {
    const result = plan(4, 90, 15, 0);
    expect(fixtures(result.matches)).toEqual(["A-B", "C-D", "A-C", "B-D", "A-D", "B-C"]);
    expect(result.matchesPerTeam).toBe(3);
  });

  it("runs the matches back to back from kick-off and fills a 90-minute booking", () => {
    const result = plan(4, 90, 15, 0);
    expect(result.matches.map((m) => (m.start.getTime() - KICK_OFF.getTime()) / MINUTE)).toEqual([0, 15, 30, 45, 60, 75]);
    expect((result.matches[5].end.getTime() - KICK_OFF.getTime()) / MINUTE).toBe(90);
    expect(result.unusedMinutes).toBe(0);
  });

  it("counts a break between matches against the session", () => {
    const result = plan(3, 75, 15, 5);
    expect(result.matches.map((m) => (m.start.getTime() - KICK_OFF.getTime()) / MINUTE)).toEqual([0, 20, 40]);
    expect(result.unusedMinutes).toBe(20);
  });

  it("schedules whole cycles only, and says how much of the booking is left", () => {
    expect(plan(3, 120, 15, 0).matches).toHaveLength(6);
    expect(plan(4, 120, 15, 0).matches).toHaveLength(6);
    expect(plan(4, 120, 15, 0).unusedMinutes).toBe(30);
    expect(plan(3, 135, 15, 0).matches).toHaveLength(9);
  });

  it("refuses a team count it has no pattern for", () => {
    expect(planWeeklySession(1, KICK_OFF, 90, 15, 0)).toMatchObject({ ok: false, error: expect.stringContaining("2 to 4 teams") });
    expect(planWeeklySession(5, KICK_OFF, 90, 15, 0)).toMatchObject({ ok: false, error: expect.stringContaining("2 to 4 teams") });
  });

  it("refuses a session too short for every team to play alike", () => {
    const result = planWeeklySession(4, KICK_OFF, 60, 15, 0);
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining("4 teams need 6 matches") });
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining("90 minutes") });
  });
});

describe("reordering the matches", () => {
  it("gives a moved match the time of the slot it lands in", () => {
    const { matches } = plan(4, 90, 15, 0);
    // B–C, planned last, dragged to the top.
    const order = moveItem([0, 1, 2, 3, 4, 5], 5, 0);
    const reordered = reorderMatches(matches, order);

    expect(fixtures(reordered)).toEqual(["B-C", "A-B", "C-D", "A-C", "B-D", "A-D"]);
    expect(reordered.map((m) => m.start)).toEqual(matches.map((m) => m.start));
    expect(reordered.map((m) => m.order)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("moves an item down as well as up", () => {
    expect(moveItem(["a", "b", "c", "d"], 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveItem(["a", "b", "c", "d"], 3, 1)).toEqual(["a", "d", "b", "c"]);
  });

  it("points out a team playing three in a row, which the planned order never has", () => {
    const { matches } = plan(3, 90, 15, 0);
    expect(longRuns(matches).flat()).toEqual([]);

    // A–B, C–A, A–B: A plays all three.
    const tiring = reorderMatches(matches, [0, 2, 3, 1, 4, 5]);
    expect(fixtures(tiring).slice(0, 3)).toEqual(["A-B", "C-A", "A-B"]);
    expect(longRuns(tiring)[2]).toEqual([0]);
  });
});

describe("two teams and a chosen number of matches", () => {
  it("has two teams meet every match, home and away taking turns", () => {
    expect(fixtures(plan(2, 90, 15, 0).matches)).toEqual(["A-B", "B-A", "A-B", "B-A", "A-B", "B-A"]);
  });

  it("plays the chosen number of matches", () => {
    const result = planWeeklySession(2, KICK_OFF, 90, 30, 0, 3);
    if (!result.ok) throw new Error(result.error);
    expect(result.matches.map((m) => (m.start.getTime() - KICK_OFF.getTime()) / MINUTE)).toEqual([0, 30, 60]);
    expect(result.unusedMinutes).toBe(0);

    const oneCycle = planWeeklySession(3, KICK_OFF, 90, 15, 0, 3);
    expect(oneCycle.ok && oneCycle.matches.length).toBe(3);
  });

  it("refuses a count that would leave play unequal", () => {
    expect(planWeeklySession(4, KICK_OFF, 90, 15, 0, 4)).toMatchObject({
      ok: false,
      error: expect.stringContaining("sets of 6"),
    });
    expect(planWeeklySession(2, KICK_OFF, 90, 15, 0, 5).ok).toBe(true);
  });

  it("refuses more matches than the booking holds, with the server's wording", () => {
    expect(planWeeklySession(2, KICK_OFF, 90, 30, 0, 4)).toEqual({
      ok: false,
      error: "4 matches of 30 minutes need 120 minutes; the pitch is booked for 90.",
    });
    expect(planWeeklySession(2, KICK_OFF, 90, 30, 5, 3)).toEqual({
      ok: false,
      error: "3 matches of 30 minutes with 5-minute breaks need 100 minutes; the pitch is booked for 90.",
    });
  });

  it("offers counts in whole sets and splits the booking between them", () => {
    expect(matchCountOptions(2)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(matchCountOptions(3)).toEqual([3, 6, 9, 12]);
    expect(matchCountOptions(4)).toEqual([6, 12]);

    expect(fillMatchMinutes(90, 3, 0)).toBe(30);
    expect(fillMatchMinutes(90, 4, 5)).toBe(18); // 75 minutes of play left after three breaks
    expect(fillMatchMinutes(10, 12, 1)).toBeNull();
  });
});

describe("the default session", () => {
  it("fits six matches with 2-minute breaks into 90 minutes for 2, 3 or 4 teams", () => {
    const { sessionMinutes, matchCount, gapMinutes } = WEEKLY_DEFAULTS;
    const matchMinutes = fillMatchMinutes(sessionMinutes, matchCount, gapMinutes);
    expect(matchMinutes).toBe(13);

    [2, 3, 4].forEach((teams) => {
      const result = planWeeklySession(teams, KICK_OFF, sessionMinutes, matchMinutes!, gapMinutes, matchCount);
      if (!result.ok) throw new Error(result.error);
      expect(result.matches).toHaveLength(6);
      // 13 + 2 + 13 ...: the second match starts 15 minutes in, the last ends at 88 of the 90.
      expect((result.matches[1].start.getTime() - KICK_OFF.getTime()) / MINUTE).toBe(15);
      expect(result.unusedMinutes).toBe(2);
    });
  });
});

describe("kit colours", () => {
  const kitsOf = (matches: PlannedWeeklyMatch[]) =>
    assignKits(matches.map((m) => ({ home: TEAMS[m.homeIndex], away: TEAMS[m.awayIndex] }))).map(
      (k, i) => `${TEAMS[matches[i].homeIndex]}:${k.home[0]} ${TEAMS[matches[i].awayIndex]}:${k.away[0]}`
    );

  it("keeps the colour of a team playing back to back, as in Yellow A v Red B, then Red B v Yellow C", () => {
    expect(kitsOf(plan(3, 90, 15, 0).matches)).toEqual([
      "A:Y B:R",
      "B:R C:Y", // B stays red
      "C:Y A:R", // C stays yellow; A changed while resting
      "A:R B:Y", // A stays red
      "B:Y C:R", // B stays yellow
      "C:R A:Y", // C stays red
    ]);
  });

  it("gives 4 teams one change each for A and D, none between back-to-back matches", () => {
    expect(kitsOf(plan(4, 90, 15, 0).matches)).toEqual([
      "A:Y B:R",
      "C:Y D:R",
      "A:R C:Y", // C stays yellow
      "B:R D:Y", // both last wore red: the away side changes
      "A:R D:Y", // D stays yellow, A keeps red
      "B:R C:Y", // both keep their last colour
    ]);
  });

  it("never changes a back-to-back team's colour, in any order", () => {
    const { matches } = plan(4, 90, 15, 0);
    const changesBetweenBackToBack = [[5, 4, 3, 2, 1, 0], [0, 2, 4, 1, 3, 5], [1, 0, 3, 2, 5, 4]].flatMap((order) => {
      const reordered = reorderMatches(matches, order);
      const kits = assignKits(reordered.map((m) => ({ home: m.homeIndex, away: m.awayIndex })));
      const kitIn = (i: number, team: number) => (reordered[i].homeIndex === team ? kits[i].home : kits[i].away);
      return reordered.slice(1).flatMap((m, j) => {
        const before = reordered[j];
        return [m.homeIndex, m.awayIndex]
          .filter((team) => team === before.homeIndex || team === before.awayIndex)
          .filter((team) => kitIn(j + 1, team) !== kitIn(j, team))
          .map((team) => `order ${order.join("")}: ${TEAMS[team]} changes before match ${j + 2}`);
      });
    });
    expect(changesBetweenBackToBack).toEqual([]);
  });

  it("keeps two teams in the same colours all session", () => {
    expect(new Set(kitsOf(plan(2, 90, 15, 0).matches).map((s) => s.split(" ").sort().join(" ")))).toEqual(
      new Set(["A:Y B:R"])
    );
  });

  it("never changes earlier matches' colours when one is added at the end", () => {
    const { matches } = plan(4, 90, 15, 0);
    const before = assignKits(matches.map((m) => ({ home: m.homeIndex, away: m.awayIndex })));
    const after = assignKits([...matches, matches[0]].map((m) => ({ home: m.homeIndex, away: m.awayIndex })));
    expect(after.slice(0, before.length)).toEqual(before);
  });
});

describe("saved session matches", () => {
  // Saved matches as the API lists them: not necessarily in order of play.
  const saved = (id: number, order: number, home: number, away: number, status = "SCHEDULED") => ({
    id,
    matchOrder: order,
    homeTeamId: home,
    awayTeamId: away,
    matchStatus: status,
  });

  it("puts them in order of play and leaves out cancelled ones", () => {
    const matches = [saved(30, 3, 1, 3), saved(10, 1, 1, 2), saved(40, 4, 2, 3, "CANCELLED"), saved(20, 2, 2, 3)];
    expect(inPlayOrder(matches).map((m) => m.id)).toEqual([10, 20, 30]);
  });

  it("gives bibs by match id as if the cancelled match were never there", () => {
    const matches = [saved(20, 2, 2, 3), saved(15, 1, 2, 9, "CANCELLED"), saved(10, 1, 1, 2)];
    const kits = kitsByMatch(matches);
    expect(kits.has(15)).toBe(false);
    // Team 2 plays both matches back to back, so it keeps its red bibs.
    expect(kits.get(10)).toEqual({ home: "YELLOW", away: "RED" });
    expect(kits.get(20)).toEqual({ home: "RED", away: "YELLOW" });
  });
});
