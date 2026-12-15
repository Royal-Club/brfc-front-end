import { IBadgeEarning } from "../../state/features/points/pointsTypes";
import { monthLabel } from "../Rankings/pointsUtils";

/**
 * Award dates are club-time calendar days ("2026-12-11") and months ("2026-11"), not instants:
 * they are read and written in UTC so no viewer's zone moves them a day.
 */
const asDate = (day: string) => {
    const [y, m, d] = day.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d));
};

/**
 * The asked-for parts in order, space-separated: engines disagree on the punctuation between
 * them ("Fri, 11 Dec" or "Fri 11 Dec"), so it is put together here, as the match dates are.
 */
const format = (day: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" })
        .formatToParts(asDate(day))
        .filter((part) => part.type !== "literal")
        .map((part) => part.value)
        .join(" ");

/** The calendar day some days after (or before) another: ("2026-12-07", 6) is "2026-12-13". */
export const shiftDay = (day: string, by: number) => {
    const date = asDate(day);
    date.setUTCDate(date.getUTCDate() + by);
    return date.toISOString().slice(0, 10);
};

/** "Fri, 11 Dec 2026": the weekday set off, as the award cards and their history date a day. */
export const dayHeading = (day: string) =>
    `${format(day, { weekday: "short" })}, ${format(day, { day: "numeric", month: "short", year: "numeric" })}`;

/** "Fri 11 Dec 2026", or "Fri 11 Dec" without the year. */
export const dayLabel = (day: string, withYear = true) =>
    format(day, { weekday: "short", day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}) });

/** "7–13 Dec 2026", "30 Nov – 6 Dec 2026", "28 Dec 2026 – 3 Jan 2027". */
export const weekLabel = (firstDay: string, lastDay: string) => {
    const [fy, fm] = firstDay.split("-");
    const [ly, lm] = lastDay.split("-");
    const last = format(lastDay, { day: "numeric", month: "short", year: "numeric" });
    if (fy !== ly) return `${format(firstDay, { day: "numeric", month: "short", year: "numeric" })} – ${last}`;
    if (fm !== lm) return `${format(firstDay, { day: "numeric", month: "short" })} – ${last}`;
    return `${Number(firstDay.split("-")[2])}–${last}`;
};

/** When a badge was earned, in its own terms: the month, the week, or the match day. */
export const earningWhen = (type: string, earning: IBadgeEarning) => {
    if (type === "PLAYER_OF_THE_MONTH" && earning.period) return monthLabel(earning.period);
    if (type === "PLAYER_OF_THE_WEEK" && earning.period) return weekLabel(earning.period, earning.earnedOn);
    return dayLabel(earning.earnedOn);
};
