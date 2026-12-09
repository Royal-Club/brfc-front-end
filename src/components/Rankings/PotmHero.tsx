import React, { CSSProperties, ReactNode } from "react";
import { CrownFilled, TrophyFilled } from "@ant-design/icons";
import { IMonthlyAward, IRankingRow } from "../../state/features/points/pointsTypes";
import { formatMatchDate } from "../../utils/matchTime";
import Laurel, { Wreath } from "./Laurel";
import { initials } from "./RankingRows";
import { MEDAL_COLOR, monthLabel } from "./pointsUtils";

/** Final once the award is published; live while the month runs; provisional after it, until then. */
export type HeroState = "final" | "live" | "provisional";

export interface HeroPodium {
    month: string;
    state: HeroState;
    /** First, second and third; null where nobody is placed yet. */
    places: Array<IRankingRow | null>;
    matches: number;
    publishedAt?: string | null;
}

/** The published award, if there is one; else the month's standings as they are now. */
export const heroPodium = (
    month: string,
    award: IMonthlyAward | null | undefined,
    rows: IRankingRow[] | undefined,
    matches: number,
    running: boolean,
): HeroPodium => {
    if (award && award.status === "PUBLISHED") {
        return {
            month,
            state: "final",
            places: [1, 2, 3].map((p) => award.podium.find((r) => r.position === p) ?? null),
            matches: award.matchesCounted,
            publishedAt: award.publishedAt,
        };
    }
    return {
        month,
        state: running ? "live" : "provisional",
        places: [0, 1, 2].map((i) => rows?.[i] ?? null),
        matches,
    };
};

const medal = (position: number): CSSProperties => ({ ["--medal" as string]: MEDAL_COLOR[position - 1] });

/** The numbers behind the points, for the tooltip: the pedestal itself carries name and points only. */
const statLine = (r: IRankingRow) =>
    [`${r.goals} ${r.goals === 1 ? "goal" : "goals"}`, `${r.assists} ${r.assists === 1 ? "assist" : "assists"}`, `${r.motmAwards} Man of the Match`].join(" · ");

interface Props {
    podium: HeroPodium;
    photos: Record<number, string | undefined>;
    onPlayer: (playerId: number) => void;
    /** Beside the podium on wide screens, under it on narrow ones. */
    aside?: ReactNode;
    /** Leave the aside out on a narrow stage instead of stacking it under the podium. */
    asideWideOnly?: boolean;
    /** The pennant on the left; only where there is room for it. */
    ribbon?: boolean;
    footer?: ReactNode;
}

/**
 * Player of the Month as a stage: the title under a crown, the month on a ribbon, and the three
 * best on a podium, the leader in the middle. While the month runs it is the race so far.
 */
/** A podium photo: the player's picture, or their initials, in a ring of their place's metal. */
function PodiumFace({ src, name }: { src?: string; name: string }) {
    return <span className="rk-hp__face">{src ? <img src={src} alt="" /> : <span>{initials(name)}</span>}</span>;
}

export default function PotmHero({ podium, photos, onPlayer, aside, asideWideOnly, ribbon, footer }: Props) {
    const { month, state, places, matches } = podium;
    const empty = places.every((p) => p === null);
    const stateText =
        state === "final"
            ? `Winners${podium.publishedAt ? ` · published ${formatMatchDate(podium.publishedAt).split(" · ")[0]}` : ""}`
            : state === "live"
              ? `Live standings · ${matches} ${matches === 1 ? "match" : "matches"} so far · decided when the month ends`
              : `Provisional · ${matches} ${matches === 1 ? "match" : "matches"} · waiting to be published`;

    return (
        <section
            className={`rk-hero${aside ? " rk-hero--aside" : ""}${aside && asideWideOnly ? " rk-hero--aside-wide" : ""}${ribbon ? " rk-hero--ribbon" : ""}`}
            aria-label={`Player of the Month, ${monthLabel(month)}`}
        >
            <div className="rk-hero__stage">
                {ribbon && (
                    <div className="rk-hero__ribbon" aria-hidden>
                        <div className="rk-hero__ribbon-in">
                            <span className="rk-hero__ribbon-cup">
                                <Laurel side="left" height={40} />
                                <TrophyFilled />
                                <Laurel side="right" height={40} />
                            </span>
                            <b>Player of the Month</b>
                            <span>{state === "final" ? "Top 3 performers" : "Top 3 so far"}</span>
                            <small>({monthLabel(month)})</small>
                        </div>
                    </div>
                )}

                <div className="rk-hero__main">
                    <header className="rk-hero__title">
                        <CrownFilled className="rk-hero__crown" aria-hidden />
                        <div className="rk-hero__heading">
                            <Laurel side="left" height={58} className="rk-hero__laurel" />
                            <div>
                                <span className="rk-hero__club">Royal Football Club</span>
                                <h2>Player of the Month</h2>
                            </div>
                            <Laurel side="right" height={58} className="rk-hero__laurel" />
                        </div>
                        <div className="rk-hero__banner">{monthLabel(month)}</div>
                        <span className={`rk-hero__state rk-hero__state--${state}`}>
                            {state === "live" && <span className="rk-hero__dot" aria-hidden />}
                            {stateText}
                        </span>
                    </header>

                    {empty ? (
                        <p className="rk-hero__empty">No completed matches this month yet. The race starts with the first one.</p>
                    ) : (
                        <div className="rk-hero__podium">
                            {places.map((row, i) => {
                                const position = i + 1;
                                if (!row) {
                                    return (
                                        <div key={position} className={`rk-hp rk-hp--${position} rk-hp--vacant`} style={medal(position)}>
                                            <span className="rk-hp__photo">
                                                <span className="rk-hp__face">
                                                    <span>?</span>
                                                </span>
                                                <span className="rk-hp__badge">{position}</span>
                                            </span>
                                            <span className="rk-hp__base">
                                                <b>Nobody yet</b>
                                            </span>
                                            <span className="rk-hp__floor" aria-hidden />
                                        </div>
                                    );
                                }
                                return (
                                    <button
                                        key={position}
                                        type="button"
                                        className={`rk-hp rk-hp--${position}`}
                                        style={medal(position)}
                                        disabled={row.playerId == null}
                                        onClick={() => row.playerId != null && onPlayer(row.playerId)}
                                        title={statLine(row)}
                                        aria-label={`${position}. ${row.playerName}, ${row.points} points: ${statLine(row)}`}
                                    >
                                        <span className="rk-hp__photo">
                                            <Wreath metal={i} className="rk-hp__wreath" />
                                            <PodiumFace
                                                src={row.playerId != null ? photos[row.playerId] : undefined}
                                                name={row.playerName}
                                            />
                                            <span className="rk-hp__badge">{position}</span>
                                        </span>
                                        <span className="rk-hp__base">
                                            <b>{row.playerName}</b>
                                            <span className="rk-hp__pts">
                                                <strong>{row.points}</strong> Points
                                                {row.tied && state !== "final" && <span className="rk-tie">Level</span>}
                                            </span>
                                        </span>
                                        <span className="rk-hp__floor" aria-hidden />
                                    </button>
                                );
                            })}
                        </div>
                    )}
                    {footer && <div className="rk-hero__foot">{footer}</div>}
                </div>

                {aside && <div className="rk-hero__aside">{aside}</div>}
            </div>
        </section>
    );
}
