import React from "react";

/** The colours the icons are drawn in; text beside them stays in the page's own inks. */
export const EVENT_INK = {
    ball: "#F5F7FA",
    seam: "#0E1830",
    yellow: "#F5C842",
    red: "#E5484D",
    on: "#43C46F",
    injury: "#FF8A3D",
};

/** What each event is called in the timeline and on the recorder. */
export const EVENT_LABEL: Record<string, string> = {
    GOAL: "Goal",
    OWN_GOAL: "Own goal",
    ASSIST: "Assist",
    YELLOW_CARD: "Yellow card",
    RED_CARD: "Red card",
    SUBSTITUTION: "Substitution",
    INJURY: "Injury",
    MATCH_STARTED: "Kick-off",
    MATCH_COMPLETED: "Full time",
};

export const eventLabel = (eventType: string): string =>
    EVENT_LABEL[eventType] ?? eventType.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase());

const Ball = ({ ring }: { ring?: string }) => (
    <>
        <circle cx="12" cy="12" r="9.5" fill={EVENT_INK.ball} stroke={ring} strokeWidth={ring ? 2 : 0} />
        <path d="M12 7.6l3.3 2.4-1.26 3.9H9.96L8.7 10z" fill={EVENT_INK.seam} />
        <path
            d="M12 2.6v5M15.3 10l4.9-1.6M14.04 13.9l3 4.1M9.96 13.9l-3 4.1M8.7 10L3.8 8.4"
            stroke={EVENT_INK.seam}
            strokeWidth="1.2"
            fill="none"
        />
    </>
);

const Card = ({ fill }: { fill: string }) => (
    <rect x="7.2" y="3.6" width="9.6" height="15" rx="1.8" fill={fill} transform="rotate(10 12 12)" />
);

const SHAPES: Record<string, React.ReactNode> = {
    GOAL: <Ball />,
    // The same ball, ringed red: it went in, for the other side.
    OWN_GOAL: <Ball ring={EVENT_INK.red} />,
    YELLOW_CARD: <Card fill={EVENT_INK.yellow} />,
    RED_CARD: <Card fill={EVENT_INK.red} />,
    SUBSTITUTION: (
        <g fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 19.5V5.5M4.6 8.9L8 5.5l3.4 3.4" stroke={EVENT_INK.on} />
            <path d="M16 4.5v14M12.6 15.1L16 18.5l3.4-3.4" stroke={EVENT_INK.red} />
        </g>
    ),
    INJURY: (
        <>
            <rect x="3" y="3" width="18" height="18" rx="5" fill={EVENT_INK.injury} />
            <path d="M10 6.5h4v3.5h3.5v4H14v3.5h-4V14H6.5v-4H10z" fill="#FFFFFF" />
        </>
    ),
    ASSIST: (
        <g fill="none" stroke="#5B9BFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 17c4-1 7-4 9-9" />
            <path d="M9.5 7.5L13 8l.5 3.5" />
            <circle cx="18" cy="16" r="3" />
        </g>
    ),
};

interface MatchEventIconProps {
    type: string;
    size?: number;
    title?: string;
}

/** A match event drawn small: ball, card, substitution arrows or an injury cross. */
export default function MatchEventIcon({ type, size = 18, title }: MatchEventIconProps) {
    const shape = SHAPES[type] ?? SHAPES.GOAL;
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            role={title ? "img" : undefined}
            aria-label={title}
            aria-hidden={title ? undefined : true}
            style={{ display: "block", flex: "none" }}
        >
            {title && <title>{title}</title>}
            {shape}
        </svg>
    );
}
