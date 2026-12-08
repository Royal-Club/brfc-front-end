/**
 * The order and times of a weekly session's matches, for the live preview while it is set up.
 *
 * Mirrors WeeklyFixturePlanner on the server, which decides what is actually saved: change both
 * together. Each team count has a fixed cycle in which every team plays the same number of matches:
 *   2 teams: A–B, B–A (they meet every match; home and away take turns)
 *   3 teams: A–B, B–C, C–A (each plays two, sits one out)
 *   4 teams: A–B, C–D, A–C, B–D, A–D, B–C (each pair once, three matches each)
 * Play stays equal when the match count is a whole number of fair units: one match for 2 teams, a
 * whole cycle for 3 or 4. Without a chosen count the session holds as many as fit. A, B, C and D
 * are the teams in the order given.
 */

export const WEEKLY_MIN_TEAMS = 2;
export const WEEKLY_MAX_TEAMS = 4;
export const WEEKLY_MAX_MATCHES = 30;

/**
 * The usual session: the field is booked for 90 minutes for 6 matches with a 2-minute break between
 * them, which leaves 13 minutes a match. 15 is the length when the booking decides the count.
 */
export const WEEKLY_DEFAULTS = {
  sessionMinutes: 90,
  matchCount: 6,
  matchMinutes: 15,
  gapMinutes: 2,
} as const;

const CYCLES: Record<number, Array<[number, number]>> = {
  2: [[0, 1], [1, 0]],
  3: [[0, 1], [1, 2], [2, 0]],
  4: [[0, 1], [2, 3], [0, 2], [1, 3], [0, 3], [1, 2]],
};

export interface PlannedWeeklyMatch {
  order: number;
  homeIndex: number;
  awayIndex: number;
  start: Date;
  end: Date;
}

export type WeeklyPlan =
  | { ok: true; matches: PlannedWeeklyMatch[]; matchesPerTeam: number; unusedMinutes: number }
  | { ok: false; error: string };

const MINUTE_MS = 60_000;

const minutesNeeded = (matches: number, matchMinutes: number, gapMinutes: number) =>
  matches * matchMinutes + (matches - 1) * gapMinutes;

/**
 * The smallest number of matches in which every team plays the same number: 1 for 2 teams, who play
 * every match, and a whole cycle for 3 or 4.
 */
export function fairUnit(teamCount: number): number {
  return teamCount === 2 ? 1 : CYCLES[teamCount]?.length ?? 1;
}

/** The match counts to offer for a team count: whole fair units, up to 12 matches. */
export function matchCountOptions(teamCount: number): number[] {
  const unit = fairUnit(teamCount);
  return Array.from({ length: Math.floor(12 / unit) }, (_, i) => (i + 1) * unit);
}

/**
 * How long each of `matchCount` matches can last to fill the booking, whole minutes; null when
 * they can't get a minute each.
 */
export function fillMatchMinutes(sessionMinutes: number, matchCount: number, gapMinutes: number): number | null {
  const minutes = Math.floor((sessionMinutes - (matchCount - 1) * gapMinutes) / matchCount);
  return minutes >= 1 ? minutes : null;
}

/** @param matchCount how many matches to play; null for as many as fit */
export function planWeeklySession(
  teamCount: number,
  start: Date,
  sessionMinutes: number,
  matchMinutes: number,
  gapMinutes: number,
  matchCount: number | null = null,
): WeeklyPlan {
  if (teamCount < WEEKLY_MIN_TEAMS || teamCount > WEEKLY_MAX_TEAMS) {
    return {
      ok: false,
      error: `A weekly session is for 2 to 4 teams; ${teamCount} ${teamCount === 1 ? "team is" : "teams are"} selected.`,
    };
  }
  if (!(matchMinutes >= 1)) return { ok: false, error: "A match lasts at least a minute." };
  if (!(gapMinutes >= 0)) return { ok: false, error: "The break between matches cannot be negative." };
  if (!(sessionMinutes > 0)) return { ok: false, error: "Enter how long the field is booked." };

  const cycle = CYCLES[teamCount];
  const unit = fairUnit(teamCount);
  let count: number;
  if (matchCount == null) {
    // n matches need n * match + (n - 1) * gap minutes: no break after the last one.
    const slots = sessionMinutes < matchMinutes ? 0 : Math.floor((sessionMinutes + gapMinutes) / (matchMinutes + gapMinutes));
    count = Math.floor(slots / unit) * unit;
    if (count === 0) {
      return {
        ok: false,
        error:
          unit === 1
            ? `A ${matchMinutes}-minute match does not fit in the ${sessionMinutes} minutes booked.`
            : `${teamCount} teams need ${unit} matches for everyone to play the same number, which takes ${minutesNeeded(unit, matchMinutes, gapMinutes)} minutes; the session is ${sessionMinutes}.`,
      };
    }
  } else {
    count = matchCount;
    if (count < 1 || count > WEEKLY_MAX_MATCHES) {
      return { ok: false, error: `Choose between 1 and ${WEEKLY_MAX_MATCHES} matches.` };
    }
    if (count % unit !== 0) {
      return {
        ok: false,
        error: `With ${teamCount} teams the matches go in sets of ${unit} so everyone plays the same number; ${count} is not a whole set.`,
      };
    }
    const needed = minutesNeeded(count, matchMinutes, gapMinutes);
    if (needed > sessionMinutes) {
      const breaks = gapMinutes > 0 ? ` with ${gapMinutes}-minute breaks` : "";
      return {
        ok: false,
        error: `${count} matches of ${matchMinutes} minutes${breaks} need ${needed} minutes; the pitch is booked for ${sessionMinutes}.`,
      };
    }
  }

  const matches = Array.from({ length: count }, (_, i) => {
    const [homeIndex, awayIndex] = cycle[i % cycle.length];
    const startMs = start.getTime() + i * (matchMinutes + gapMinutes) * MINUTE_MS;
    return {
      order: i + 1,
      homeIndex,
      awayIndex,
      start: new Date(startMs),
      end: new Date(startMs + matchMinutes * MINUTE_MS),
    };
  });

  return {
    ok: true,
    matches,
    matchesPerTeam: (count * 2) / teamCount,
    unusedMinutes: sessionMinutes - minutesNeeded(count, matchMinutes, gapMinutes),
  };
}

/**
 * The plan's matches played in another order: `order` lists indexes into `matches`, first to last.
 * The times stay with the positions, so whichever match comes first takes the first slot. The
 * server's WeeklyFixturePlanner.reorder does the same with what is sent.
 */
export function reorderMatches(matches: PlannedWeeklyMatch[], order: number[]): PlannedWeeklyMatch[] {
  return order.map((from, position) => ({
    ...matches[from],
    order: position + 1,
    start: matches[position].start,
    end: matches[position].end,
  }));
}

/** `list` with the item at `from` moved to `to`, the others keeping their relative order. */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

/**
 * For each match, the teams playing at least `run` matches in a row by then (team indexes), so a
 * hand-made order that tires one team out can be pointed out.
 */
export function longRuns(matches: PlannedWeeklyMatch[], run = 3): number[][] {
  const streak = new Map<number, number>();
  return matches.map((m) => {
    const playing = [m.homeIndex, m.awayIndex];
    Array.from(streak.keys())
      .filter((team) => !playing.includes(team))
      .forEach((team) => streak.delete(team));
    playing.forEach((team) => streak.set(team, (streak.get(team) ?? 0) + 1));
    return playing.filter((team) => (streak.get(team) ?? 0) >= run);
  });
}

/** The names WeeklyFixtureService gives the round and group a weekly setup creates. */
export const WEEKLY_ROUND_NAME = "Matchday";
export const WEEKLY_GROUP_NAME = "League";

/**
 * The two sets of bibs a weekly session plays in. Shown only, never saved: each match's colours
 * follow from the order of play (see assignKits).
 */
export type Kit = "YELLOW" | "RED";
export const KIT_DETAILS: Record<Kit, { label: string; color: string }> = {
  YELLOW: { label: "Yellow", color: "#fadb14" },
  RED: { label: "Red", color: "#f5222d" },
};

const otherKit = (kit: Kit): Kit => (kit === "YELLOW" ? "RED" : "YELLOW");

/**
 * Which colour each side wears, match by match, so bibs change as little as possible. Every match
 * has one side in each colour, and:
 *   - a team that played the match before keeps its colour, so nobody changes between back-to-back
 *     matches;
 *   - otherwise a team keeps the colour it last wore where it can; when both last wore the same
 *     colour the home team keeps it and the away team changes;
 *   - a team's first match: the other side's colour decides, and the very first match is
 *     yellow (home) against red (away).
 * A match's colours depend only on the matches before it, so adding a match at the end never
 * changes the colours of those already listed.
 *
 * @param matches the matches in the order they are played; `home` and `away` identify the teams
 */
export function assignKits<T>(matches: Array<{ home: T; away: T }>): Array<{ home: Kit; away: Kit }> {
  const lastKit = new Map<T, Kit>();
  let previous: { home: T; away: T } | null = null;

  return matches.map((match) => {
    const playedLast = (team: T) => previous !== null && (previous.home === team || previous.away === team);
    const homeLast = lastKit.get(match.home);
    const awayLast = lastKit.get(match.away);

    let home: Kit;
    if (playedLast(match.home) && homeLast) {
      home = homeLast;
    } else if (playedLast(match.away) && awayLast) {
      home = otherKit(awayLast);
    } else if (homeLast) {
      // Both rested, or only the home team has worn a colour: it keeps its own. If both last wore
      // the same colour, the away team is the one that changes.
      home = homeLast;
    } else if (awayLast) {
      home = otherKit(awayLast);
    } else {
      home = "YELLOW";
    }
    const kits = { home, away: otherKit(home) };

    lastKit.set(match.home, kits.home);
    lastKit.set(match.away, kits.away);
    previous = match;
    return kits;
  });
}

/** What the session helpers below need of a saved match. */
interface SessionMatch {
  id: number;
  homeTeamId: number;
  awayTeamId: number;
  matchOrder: number;
  matchStatus: string;
}

/** A session's matches in the order they are played. Cancelled ones are never played, so they are left out. */
export const inPlayOrder = <M extends SessionMatch>(matches: M[]): M[] =>
  matches.filter((m) => m.matchStatus !== "CANCELLED").sort((a, b) => a.matchOrder - b.matchOrder);

/**
 * Bib colours for a weekly session's saved matches, by match id, worked out from the order of play
 * each time (they are not saved). The match list and the schedule image both use this, so they agree.
 */
export function kitsByMatch(matches: SessionMatch[]): Map<number, { home: Kit; away: Kit }> {
  const played = inPlayOrder(matches);
  const kits = assignKits(played.map((m) => ({ home: m.homeTeamId, away: m.awayTeamId })));
  return new Map(played.map((m, i) => [m.id, kits[i]]));
}
