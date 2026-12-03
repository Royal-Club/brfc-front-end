import { useEffect, useState } from "react";

export interface Countdown {
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
    /** Milliseconds left; 0 once the target has passed. */
    remainingMs: number;
    passed: boolean;
}

const split = (target: number, now: number): Countdown => {
    const remainingMs = Math.max(0, target - now);
    const totalSeconds = Math.floor(remainingMs / 1000);
    return {
        days: Math.floor(totalSeconds / 86400),
        hours: Math.floor((totalSeconds % 86400) / 3600),
        minutes: Math.floor((totalSeconds % 3600) / 60),
        seconds: totalSeconds % 60,
        remainingMs,
        passed: remainingMs === 0,
    };
};

/**
 * Live time left until `target` (epoch ms), re-rendering once a second until it arrives.
 * Stops ticking once passed, and returns null when there is no valid target.
 */
export default function useCountdown(target: number | null | undefined): Countdown | null {
    const valid = typeof target === "number" && Number.isFinite(target);
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        if (!valid || (target as number) <= Date.now()) return;
        const id = window.setInterval(() => {
            const t = Date.now();
            setNow(t);
            if (t >= (target as number)) window.clearInterval(id);
        }, 1000);
        return () => window.clearInterval(id);
    }, [target, valid]);

    return valid ? split(target as number, now) : null;
}
