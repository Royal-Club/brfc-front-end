import { PlayerMetric } from "../../interfaces/IPlayerCollectionMetrics";

/*
 * Turns the collection metrics into what the contributions views draw: one row per player, one
 * cell per month with a status. The desktop grid and the phone cards both read this, so they can
 * never disagree about who is Due.
 */

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const MONTHS_LONG = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
];

/**
 * - paid: money came in for the month
 * - due: the current month, an active player, nothing paid and not excused
 * - hold: a pause excused the month, so nothing is owed
 * - future: later this year
 * - none: an earlier month with nothing paid. Not called "missed": the data has no join date, so
 *   it cannot tell a skipped month from one before the player joined.
 */
export type CellState = "paid" | "due" | "hold" | "future" | "none";

export interface ContributionCell {
    month: number;
    amount: number;
    state: CellState;
}

export interface ContributionRow {
    id: number;
    name: string;
    active: boolean;
    photo?: string;
    cells: ContributionCell[];
    total: number;
    paidMonths: number;
    dueNow: boolean;
}

export const buildRows = (
    metrics: PlayerMetric[],
    year: number | null,
    now: { year: number; month: number },
    photoById: Record<number, string | undefined>
): ContributionRow[] =>
    metrics.map((player) => {
        const amounts = player.yearMonthAmount[String(year ?? "")] || {};
        const onHold = player.onHoldYearMonths?.[String(year ?? "")] ?? [];
        const isCurrentYear = year === now.year;

        const cells = MONTHS.map((_, i): ContributionCell => {
            const month = i + 1;
            const amount = Number(amounts[month]) || 0;
            let state: CellState = "none";
            if (amount > 0) state = "paid";
            else if (onHold.includes(month)) state = "hold";
            else if (isCurrentYear && month === now.month && player.active) state = "due";
            else if (isCurrentYear && month > now.month) state = "future";
            return { month, amount, state };
        });

        return {
            id: player.playerId,
            name: player.playerName,
            active: player.active,
            photo: photoById[player.playerId],
            cells,
            total: cells.reduce((sum, c) => sum + c.amount, 0),
            paidMonths: cells.filter((c) => c.state === "paid").length,
            dueNow: cells.some((c) => c.state === "due"),
        };
    });

/** The amount most payments are, i.e. the usual monthly fee. Cells at that amount show a tick. */
export const usualAmount = (rows: ContributionRow[]): number | null => {
    const counts = new Map<number, number>();
    rows.forEach((r) =>
        r.cells.forEach((c) => {
            if (c.amount > 0) counts.set(c.amount, (counts.get(c.amount) || 0) + 1);
        })
    );
    let best: number | null = null;
    let most = 0;
    counts.forEach((n, amount) => {
        if (n > most) {
            most = n;
            best = amount;
        }
    });
    return best;
};

export const taka = (n: number) => n.toLocaleString("en-US");

/** Short form for a pill: 500, 1,500, 12k. */
export const shortAmount = (n: number) => (n >= 10000 ? `${Math.round(n / 1000)}k` : taka(n));

export const cellTitle = (cell: ContributionCell, year: number | null) => {
    const when = `${MONTHS_LONG[cell.month - 1]} ${year ?? ""}`;
    switch (cell.state) {
        case "paid":
            return `${when}: paid ৳${taka(cell.amount)}`;
        case "due":
            return `${when}: due, not paid yet`;
        case "hold":
            return `${when}: on hold, nothing owed`;
        case "future":
            return `${when}: upcoming`;
        default:
            return `${when}: nothing paid`;
    }
};
