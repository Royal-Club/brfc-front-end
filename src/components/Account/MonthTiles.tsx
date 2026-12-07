import { useEffect, useRef } from "react";
import dayjs from "dayjs";
import { fmtMoney } from "../../utils/acFormat";

export interface MonthTotal {
    /** Money in the month. */
    total: number;
    /** How many of the counted thing: players who paid, bills paid. */
    count: number;
}

/** What a month's count is of, for its tile: "6 players" wide, "6 paid" narrow. */
export interface MonthUnit {
    one: string;
    many: string;
    /** The narrow tile's word, after the number. */
    short: string;
    /** Joins the amount and the count in the label: "৳6,000 from 6 players", "৳900 on 3 bills". */
    joiner: string;
}

/** Whole taka for a tile; the exact figure is in its label and in the rows. */
const fmtWhole = (value: number) => Math.round(value).toLocaleString("en-US");

/** "13.5k" where twelve tiles across leave no room for the whole figure. */
const fmtCompact = (value: number) => {
    if (value >= 100000) return `${Math.round(value / 1000)}k`;
    if (value >= 1000) return `${(value / 1000).toFixed(1).replace(/\.0$/, "")}k`;
    return String(Math.round(value));
};

/**
 * The year at a glance: a tile per month with its total and count, and a fill bar against the
 * year's biggest month. A tile is also the month filter for the rows under it. Shared by the
 * collections and the bill payments pages; styles are the acl-mo rules in acPages.css.
 */
function MonthTiles({
    title,
    year,
    months,
    unit,
    selected,
    onSelect,
}: {
    title: string;
    year: number;
    months: MonthTotal[];
    unit: MonthUnit;
    selected: number | null;
    onSelect: (month: number | null) => void;
}) {
    const now = dayjs();
    const thisMonth = year === now.year() ? now.month() : -1;
    const peak = Math.max(0, ...months.map(m => m.total));
    const yearTotal = months.reduce((sum, m) => sum + m.total, 0);
    const gridRef = useRef<HTMLDivElement>(null);

    // On a phone the tiles scroll sideways; bring the month that matters into view.
    useEffect(() => {
        const grid = gridRef.current;
        if (!grid || grid.scrollWidth <= grid.clientWidth) return;
        const focus = selected ?? (thisMonth >= 0 ? thisMonth : 11);
        const tile = grid.children[focus] as HTMLElement | undefined;
        if (tile) grid.scrollLeft = tile.offsetLeft - grid.clientWidth / 2 + tile.offsetWidth / 2;
    }, [year, selected, thisMonth]);

    const counted = (n: number) => `${n} ${n === 1 ? unit.one : unit.many}`;

    return (
        <div className="acl-months">
            <div className="acl-months__head">
                <span className="acp-panel__title">{title}</span>
                <span className="acl-months__total">
                    {year} total · <span className="acp-cur">৳</span>
                    {fmtMoney(yearTotal)}
                </span>
            </div>
            <div className="acl-months__grid" ref={gridRef} role="group" aria-label={`${title} in ${year}`}>
                {months.map((m, i) => {
                    const name = dayjs().year(year).month(i).format("MMMM YYYY");
                    const isOn = selected === i;
                    const future = year > now.year() || (year === now.year() && i > now.month());
                    const share = peak > 0 ? Math.round((m.total / peak) * 100) : 0;
                    const summary = m.total > 0 ? `৳${fmtMoney(m.total)} ${unit.joiner} ${counted(m.count)}` : "nothing";
                    return (
                        <button
                            key={i}
                            type="button"
                            className={`acl-mo${isOn ? " is-on" : ""}${i === thisMonth ? " is-now" : ""}${
                                future && m.total === 0 ? " is-future" : ""
                            }`}
                            aria-pressed={isOn}
                            aria-label={`${name}: ${summary}. ${isOn ? "Showing only this month." : "Show only this month."}`}
                            title={`${name}: ${summary}`}
                            onClick={() => onSelect(isOn ? null : i)}
                        >
                            <span className="acl-mo__name">{dayjs().month(i).format("MMM")}</span>
                            <span className="acl-mo__amt">
                                {m.total > 0 ? (
                                    <>
                                        <span className="acl-mo__full">
                                            <span className="acp-cur">৳</span>
                                            {fmtWhole(m.total)}
                                        </span>
                                        <span className="acl-mo__short">
                                            <span className="acp-cur">৳</span>
                                            {fmtCompact(m.total)}
                                        </span>
                                    </>
                                ) : (
                                    "—"
                                )}
                            </span>
                            <span className="acl-mo__sub">
                                {m.count > 0 ? (
                                    <>
                                        <span className="acl-mo__full">{counted(m.count)}</span>
                                        <span className="acl-mo__short">
                                            {m.count} {unit.short}
                                        </span>
                                    </>
                                ) : future ? (
                                    "Upcoming"
                                ) : (
                                    "None"
                                )}
                            </span>
                            <span className="acl-mo__bar" aria-hidden>
                                <span style={{ width: `${share}%` }} />
                            </span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

export default MonthTiles;
