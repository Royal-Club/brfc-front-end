import { useEffect, useState } from "react";
import { calculateElapsedTime, MatchClockFields } from "../utils/matchTimeUtils";

/** A clock never reads past two hours, however long a match was left running. */
const CLOCK_CAP_SECONDS = 120 * 60;

const pad = (value: number) => String(value).padStart(2, "0");

/** "09:23" from seconds played. */
export const formatClock = (seconds: number): string => {
    const shown = Math.min(Math.max(0, Math.floor(seconds)), CLOCK_CAP_SECONDS);
    return `${pad(Math.floor(shown / 60))}:${pad(shown % 60)}`;
};

/**
 * The match clock as "MM:SS": ticking each second while the match is ongoing, standing still while it
 * is paused, and the final time once it is completed. Read the way the server reads it.
 */
export default function useMatchClock(match: MatchClockFields): string {
    const [now, setNow] = useState(() => Date.now());
    const running = match.matchStatus === "ONGOING";

    useEffect(() => {
        if (!running) return undefined;
        setNow(Date.now());
        const timer = setInterval(() => setNow(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [running]);

    return formatClock(calculateElapsedTime(match, now));
}
