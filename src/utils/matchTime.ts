import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";

dayjs.extend(utc);

/** The club plays in Dhaka; every matchday date is shown on that clock whatever the viewer's own. */
export const CLUB_TIME_ZONE = "Asia/Dhaka";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Reads a date the API sent.
 *
 * The server runs on UTC and serialises LocalDateTime without an offset ("2026-12-05T13:00:00"),
 * which `new Date()` would read as the viewer's local time and land hours away from the real
 * kick-off. Parsed as UTC here, the same way the fixture and tournament forms already read it.
 */
export const parseServerDate = (raw?: string | null): Date | null => {
    if (!raw) return null;
    const parsed = dayjs.utc(raw);
    return parsed.isValid() ? parsed.toDate() : null;
};

/** Milliseconds since the epoch for a server date, or NaN when there is none. */
export const serverTime = (raw?: string | null): number => parseServerDate(raw)?.getTime() ?? NaN;

/** Whether a server date is behind us: a tournament's day has been played once its start has passed. */
export const hasPassed = (raw?: string | null, now: number = Date.now()): boolean => serverTime(raw) < now;

const partsOf = (date: Date, options: Intl.DateTimeFormatOptions) =>
    Object.fromEntries(
        new Intl.DateTimeFormat("en-GB", { timeZone: CLUB_TIME_ZONE, ...options })
            .formatToParts(date)
            .map((p) => [p.type, p.value]),
    ) as Record<string, string>;

export interface MatchDateParts {
    day: string;
    month: string;
    weekday: string;
    year: string;
    time: string;
}

/** Calendar pieces of a server date on the club clock, for date tiles and compact labels. */
export const getMatchDateParts = (raw?: string | null): MatchDateParts | null => {
    const date = parseServerDate(raw);
    if (!date) return null;
    const p = partsOf(date, { day: "2-digit", month: "short", weekday: "short", year: "numeric" });
    const time = new Intl.DateTimeFormat("en-US", {
        timeZone: CLUB_TIME_ZONE,
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
    }).format(date);
    return { day: p.day, month: p.month, weekday: p.weekday, year: p.year, time };
};

/** "Fri, 05 Dec 2026 · 7:00 PM" */
export const formatMatchDate = (raw?: string | null): string => {
    const p = getMatchDateParts(raw);
    return p ? `${p.weekday}, ${p.day} ${p.month} ${p.year} · ${p.time}` : "";
};

/** Whole calendar days from today to the date, both on the club clock. Negative is in the past. */
const calendarDayOffset = (date: Date, now: Date = new Date()): number => {
    const toUtcMidnight = (d: Date) => {
        const p = partsOf(d, { year: "numeric", month: "2-digit", day: "2-digit" });
        return Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day));
    };
    return Math.round((toUtcMidnight(date) - toUtcMidnight(now)) / DAY_MS);
};

/** "Today", "Tomorrow", "In 5 days", "3 weeks ago" … */
export const formatRelativeDay = (raw?: string | null, now: Date = new Date()): string => {
    const date = parseServerDate(raw);
    if (!date) return "";
    const days = calendarDayOffset(date, now);
    if (days === 0) return "Today";
    if (days === 1) return "Tomorrow";
    if (days === -1) return "Yesterday";
    const abs = Math.abs(days);
    let span: string;
    if (abs < 14) span = `${abs} days`;
    else if (abs < 60) span = `${Math.round(abs / 7)} weeks`;
    else if (abs < 365) span = `${Math.round(abs / 30)} months`;
    else span = `${Math.round(abs / 365)} year${Math.round(abs / 365) > 1 ? "s" : ""}`;
    return days > 0 ? `In ${span}` : `${span} ago`;
};

/** Finishes "Are you playing …?": "today", "tomorrow" or "on Sat, 05 Dec". */
export const formatDayPhrase = (raw?: string | null, now: Date = new Date()): string => {
    const date = parseServerDate(raw);
    const parts = getMatchDateParts(raw);
    if (!date || !parts) return "this matchday";
    const days = calendarDayOffset(date, now);
    if (days === 0) return "today";
    if (days === 1) return "tomorrow";
    return `on ${parts.weekday}, ${parts.day} ${parts.month}`;
};
