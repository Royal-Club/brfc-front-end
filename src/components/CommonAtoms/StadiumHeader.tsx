import React from "react";
// Styles: theme/stadiumHeader.css, loaded once in index.tsx.

export interface StadiumHeaderProps {
    /** Drawn on the gold crest beside the title. */
    icon: React.ReactNode;
    /** The small gold line over the title. */
    kicker: string;
    title: string;
    /** The rest of the header, such as filters, a scoreboard or actions. It wraps under the title on narrow pages. */
    children?: React.ReactNode;
    className?: string;
}

/**
 * A page's header as a floodlit pitch at night: a gold crest, broadcast lettering and whatever the
 * page puts beside them. Navy in both app themes, like the matchday card.
 *
 * The section is a size container named "sh", so a page can lay out its own parts of the header
 * by the header's width: `@container sh (max-width: 560px) { ... }`.
 */
const StadiumHeader: React.FC<StadiumHeaderProps> = ({ icon, kicker, title, children, className }) => (
    <section className={`sh club-rise${className ? ` ${className}` : ""}`}>
        <div className="sh__in">
            <div className="sh__stage" aria-hidden />
            <div className="sh__id">
                <span className="sh__crest" aria-hidden>
                    {icon}
                </span>
                <div className="sh__titles">
                    <span className="sh__kicker">{kicker}</span>
                    <h1 className="sh__title">{title}</h1>
                </div>
            </div>
            {children}
        </div>
    </section>
);

export interface SectionHeadingProps {
    /** For a list to name itself after the heading (aria-labelledby). */
    id?: string;
    title: string;
    /** Shown on a navy pill inside the tab. */
    count?: number;
    /** At the far end of the line, e.g. what the section is sorted by. */
    extra?: React.ReactNode;
}

/** A gold tab over a section of the page, as on the matchday card's panels, with stripes trailing off it. */
export const SectionHeading: React.FC<SectionHeadingProps> = ({ id, title, count, extra }) => (
    <div className="sh-heading">
        <h2 className="sh-heading__tab" id={id}>
            {title}
            {count !== undefined && (
                <>
                    {" "}
                    <span className="sh-heading__count">{count}</span>
                </>
            )}
        </h2>
        <span className="sh-heading__stripes" aria-hidden />
        <span className="sh-heading__rule" aria-hidden />
        {extra && <span className="sh-heading__extra">{extra}</span>}
    </div>
);

export default StadiumHeader;
