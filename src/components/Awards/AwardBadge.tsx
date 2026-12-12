import React, { CSSProperties, useState } from "react";
import { LockFilled } from "@ant-design/icons";
import { METALS, Wreath } from "../Rankings/Laurel";
import { initials } from "../Rankings/RankingRows";
import BadgeEmblem from "./BadgeEmblem";
import { BadgeDesign, BadgeRibbon, badgeName, designFor } from "./badgeDesigns";
import "./AwardBadge.css";

/** The ribbon's box: the band in front, its two tails folded behind. */
const RIBBON_W = 240;
const RIBBON_H = 70;
/** Room for the big line between the tails. */
const WORD_ROOM = 168;

/** The big line's size: as large as fits, smaller for a long word; a lone tag fills the band. */
const wordSize = (word: string, tag: boolean) => Math.min(tag ? 40 : 26, WORD_ROOM / Math.max(1, word.length * (tag ? 0.78 : 0.68)));

/** The ribbon across the foot of the badge: the award's name in two lines, or one short tag. */
function Ribbon({ design, metal, tag }: { design: BadgeDesign; metal: number; tag?: string }) {
    const id = `ab-rb-${React.useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
    const tone = METALS[metal] ?? METALS[0];
    const kicker = tag ? "" : design.kicker.toUpperCase();
    const word = (tag ?? design.word).toUpperCase();
    return (
        <svg className="ab__ribbon" viewBox={`0 0 ${RIBBON_W} ${RIBBON_H}`} aria-hidden focusable="false">
            <defs>
                <linearGradient id={`${id}-edge`} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor={tone.dark} />
                    <stop offset="30%" stopColor={tone.light} />
                    <stop offset="50%" stopColor={tone.shine} />
                    <stop offset="70%" stopColor={tone.light} />
                    <stop offset="100%" stopColor={tone.dark} />
                </linearGradient>
                <linearGradient id={`${id}-band`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" className="ab__band-a" />
                    <stop offset="100%" className="ab__band-b" />
                </linearGradient>
                <linearGradient id={`${id}-word`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={tone.shine} />
                    <stop offset="55%" stopColor={tone.light} />
                    <stop offset="100%" stopColor={tone.base} />
                </linearGradient>
            </defs>
            {/* Tails behind, notched; the folds where they meet the band. */}
            <polygon className="ab__tail" points="0,20 38,20 38,66 0,66 11,43" />
            <polygon className="ab__tail" points="240,20 202,20 202,66 240,66 229,43" />
            <polygon className="ab__fold" points="22,58 38,58 38,66" />
            <polygon className="ab__fold" points="218,58 202,58 202,66" />
            {/* The band, arched a little, edged in the badge's metal. */}
            <path
                className="ab__band"
                d="M22 10Q120 0 218 10V58Q120 48 22 58Z"
                fill={`url(#${id}-band)`}
                stroke={`url(#${id}-edge)`}
                strokeWidth={2.4}
            />
            {kicker && (
                <text className="ab__kicker" x={120} y={24} textAnchor="middle">
                    {kicker}
                </text>
            )}
            <text
                className="ab__word"
                x={120}
                y={kicker ? 49 : tag ? 47 : 41}
                textAnchor="middle"
                fontSize={wordSize(word, Boolean(tag))}
                fill={`url(#${id}-word)`}
            >
                {word}
            </text>
        </svg>
    );
}

/** The winner in the medallion: their photo, or their initials when there is none or it fails. */
function Portrait({ src, name }: { src?: string; name: string }) {
    const [broken, setBroken] = useState<string>();
    const shown = src && src !== broken ? src : undefined;
    return (
        <span className="ab__portrait">
            {shown ? (
                <img src={shown} alt="" draggable={false} decoding="async" onError={() => setBroken(shown)} />
            ) : (
                <span className="ab__initials">{initials(name)}</span>
            )}
        </span>
    );
}

export interface AwardBadgeProps {
    /** The badge's kind, as the server names it. */
    type: string;
    /** For tiered badges: the podium place, later the goal count or streak length. */
    tier?: number | null;
    /** The server's name for it: read out, and written on a badge this page has no design for. */
    label?: string | null;
    tierLabel?: string | null;
    /** Width in pixels; the badge is about as tall. Under 80 the ribbon is hard to read. */
    size?: number;
    /** Times earned; shown when more than once. */
    count?: number;
    /** Not earned yet: drawn in grey with a lock. */
    locked?: boolean;
    /** Takes the emblem's place: the winner's photo (or initials), for an award about one person. */
    portrait?: { src?: string; name: string };
    className?: string;
    /** Leave out of the accessibility tree when the text beside it already says what it is. */
    decorative?: boolean;
    /** One short word on the ribbon in place of the award's name, for a small badge: "DAY". */
    tag?: string;
    /** The ribbon in another colour than the design's. */
    ribbon?: BadgeRibbon;
}

/**
 * An award badge in the club's podium style: the medallion in a laurel wreath of the tier's metal,
 * as on the Player of the Month podium, with the award's name on a ribbon across its foot.
 */
export default function AwardBadge({
    type,
    tier,
    label,
    tierLabel,
    size = 112,
    count = 0,
    locked = false,
    portrait,
    className,
    decorative,
    tag,
    ribbon,
}: AwardBadgeProps) {
    const design = designFor(type, label);
    const metal = design.metal(tier);
    const tone = METALS[metal] ?? METALS[0];
    const name = badgeName(label || `${design.kicker} ${design.word}`.trim(), tierLabel);
    const spoken = locked ? `${name}, not earned yet` : count > 1 ? `${name}, earned ${count} times` : name;
    const style = { "--ab-size": `${size}px`, "--ab-metal": tone.base, "--ab-metal-light": tone.light } as CSSProperties;

    return (
        <span
            className={`ab ab--${ribbon ?? design.ribbon}${tag ? " ab--tag" : ""}${locked ? " ab--locked" : ""}${className ? ` ${className}` : ""}`}
            style={style}
            role={decorative ? undefined : "img"}
            aria-label={decorative ? undefined : spoken}
            aria-hidden={decorative || undefined}
            data-badge={type}
        >
            <span className="ab__medal">
                <Wreath metal={metal} className="ab__wreath" />
                <span className="ab__disc">
                    {portrait && !locked ? (
                        <Portrait src={portrait.src} name={portrait.name} />
                    ) : (
                        <BadgeEmblem kind={design.emblem} metal={metal} className="ab__emblem" />
                    )}
                </span>
            </span>
            <Ribbon design={design} metal={metal} tag={tag} />
            {locked && (
                <span className="ab__lock" aria-hidden>
                    <LockFilled />
                </span>
            )}
            {!locked && count > 1 && (
                <span className="ab__count" aria-hidden>
                    ×{count}
                </span>
            )}
        </span>
    );
}
