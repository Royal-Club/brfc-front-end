import React, { ReactNode, useEffect, useRef } from "react";

export interface NavView<K extends string> {
    key: K;
    label: string;
    icon: ReactNode;
    /** Something waiting in the view, counted on its tab: months an admin has to decide. */
    count?: number;
    /** What the count is, read out with the tab's name: "2 months need a decision". */
    countLabel?: string;
}

interface Props<K extends string> {
    views: Array<NavView<K>>;
    current: K;
    onOpen: (key: K) => void;
}

/**
 * A page's views as one switch along its top bar: the view on show a gold pill, the others pale
 * until pointed at. Each is a link-like button (the page keeps its view in the address), so the one
 * on show is marked as the current page rather than as a selected tab. On a narrow screen the row
 * scrolls sideways and brings the view on show into sight.
 */
export default function RankingsNav<K extends string>({ views, current, onOpen }: Props<K>) {
    const row = useRef<HTMLElement>(null);
    const on = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        const nav = row.current;
        const item = on.current;
        if (!nav || !item || nav.scrollWidth <= nav.clientWidth) return;
        // Centre it in the row by scrolling the row alone, never the page.
        nav.scrollLeft = item.offsetLeft - (nav.clientWidth - item.offsetWidth) / 2;
    }, [current]);

    return (
        <nav className="rk-nav" aria-label="Rankings views" ref={row}>
            {views.map((view) => {
                const isOn = view.key === current;
                const counted = !!view.count;
                return (
                    <button
                        key={view.key}
                        ref={isOn ? on : undefined}
                        type="button"
                        className={`rk-nav__item${isOn ? " is-on" : ""}`}
                        aria-current={isOn ? "page" : undefined}
                        // A count is read out with the view's name and what it counts.
                        aria-label={counted && view.countLabel ? `${view.label}, ${view.countLabel}` : undefined}
                        onClick={() => onOpen(view.key)}
                    >
                        <span className="rk-nav__icon" aria-hidden>
                            {view.icon}
                        </span>
                        {view.label}
                        {counted && (
                            <span className="rk-nav__count" aria-hidden title={view.countLabel}>
                                {view.count}
                            </span>
                        )}
                    </button>
                );
            })}
        </nav>
    );
}
