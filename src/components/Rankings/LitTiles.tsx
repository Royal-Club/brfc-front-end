import React, { ReactNode } from "react";

export interface LitTile {
    icon: ReactNode;
    /** The tile's colour: its rim, glow and fill. */
    tone: string;
    /** A lighter colour for the icon, when the tone is too deep to shine. */
    ink?: string;
    label: string;
    value: ReactNode;
    /** A note beside the number: a change, a rank, a month. */
    extra?: ReactNode;
}

/**
 * Headline numbers, each on its own tile lit in its colour like a scoreboard panel: the icon in the
 * colour, the number in white. Styles: .rk-kpit in Rankings.css; {@code className} picks a layout
 * such as rk-kpit--4.
 */
export default function LitTiles({ tiles, label, className }: { tiles: LitTile[]; label: string; className?: string }) {
    return (
        <ul className={className ? `rk-kpit ${className}` : "rk-kpit"} aria-label={label}>
            {tiles.map((tile) => (
                <li key={tile.label} className="rk-kpit__tile" style={{ ["--tone" as string]: tile.tone, ["--ink" as string]: tile.ink ?? tile.tone }}>
                    <span className="rk-kpit__icon" aria-hidden>
                        {tile.icon}
                    </span>
                    <span className="rk-kpit__text">
                        <small>{tile.label}</small>
                        <span className="rk-kpit__value">
                            <b>{tile.value}</b>
                            {tile.extra}
                        </span>
                    </span>
                </li>
            ))}
        </ul>
    );
}
