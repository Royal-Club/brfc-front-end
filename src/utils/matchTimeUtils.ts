import moment from "moment";

/** The parts of a match its clock is read from. */
export interface MatchClockFields {
  matchStatus: string;
  startedAt?: string | null;
  /** When the clock last started running (kick-off or resume); null while it stands still. */
  resumedAt?: string | null;
  completedAt?: string | null;
  /** Time banked before the clock last started running, or the final time once it has stopped. */
  elapsedTimeSeconds?: number | null;
}

/** Server times are UTC LocalDateTimes without a zone. */
function toMillis(serverTime: string): number {
  return moment.utc(serverTime).valueOf();
}

/**
 * Format elapsed time from seconds to MM:SS format
 */
export function formatElapsedTime(seconds: number | null | undefined): string {
  if (!seconds && seconds !== 0) return "";

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes.toString().padStart(2, "0")}:${remainingSeconds.toString().padStart(2, "0")}`;
}

/**
 * Seconds played, read the same way the server reads it: the banked time, plus the stretch since
 * the clock last started while the match is ongoing. A paused match stands still.
 *
 * Matches started before the clock kept resumedAt run from kick-off; matches completed before it
 * kept their final time fall back to kick-off to final whistle.
 */
export function calculateElapsedTime(match: MatchClockFields, now: number = Date.now()): number {
  const banked = Math.max(0, match.elapsedTimeSeconds || 0);

  switch (match.matchStatus) {
    case "ONGOING": {
      const runningSince = match.resumedAt || match.startedAt;
      if (!runningSince) return banked;
      const running = Math.floor((now - toMillis(runningSince)) / 1000);
      return banked + Math.max(0, running);
    }
    case "PAUSED":
      return banked;
    case "COMPLETED":
      if (banked > 0) return banked;
      if (match.startedAt && match.completedAt) {
        return Math.max(0, Math.floor((toMillis(match.completedAt) - toMillis(match.startedAt)) / 1000));
      }
      return 0;
    default:
      return 0;
  }
}

/** The match minute an event happening now belongs to: 0:00–0:59 is minute 0. */
export function calculateElapsedMinutes(match: MatchClockFields, now: number = Date.now()): number {
  return Math.floor(calculateElapsedTime(match, now) / 60);
}

/**
 * Format elapsed time (e.g. "45:30") for a match, live while it is ongoing.
 */
export function formatMatchTime(match: MatchClockFields, now: number = Date.now()): string {
  return formatElapsedTime(calculateElapsedTime(match, now));
}

/**
 * Check if a match is currently ongoing
 */
export function isMatchOngoing(status: string): boolean {
  return status === "ONGOING" || status === "PAUSED";
}
