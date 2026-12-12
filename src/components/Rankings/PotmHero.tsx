import React, { ReactNode, useState } from "react";
import { CrownFilled, UserOutlined } from "@ant-design/icons";
import { IMonthlyAward, IRankingRow } from "../../state/features/points/pointsTypes";
import matchBall from "../../assets/rankings/match-ball.png";
import { formatMatchDate } from "../../utils/matchTime";
import Laurel, { Wreath } from "./Laurel";
import { initials } from "./RankingRows";
import { CornerFlag } from "./SportArt";
import { TrophyIcon } from "./SportIcons";
import { monthLabel } from "./pointsUtils";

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

const pointsText = (points: number) => `${points} ${points === 1 ? "point" : "points"}`;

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
    /** A shorter stage, for the dashboard: smaller title and photos, a lower gold step. */
    compact?: boolean;
    /** A match ball and a corner flag on the pitch either side of the podium, where there is room. */
    decor?: boolean;
    /** A picture of the stadium to stand the stage in, in place of the drawn one. */
    backdrop?: string;
}

/** The pennant's cup and laurels: the gold of the trophy cabinet. */
const RIBBON_GOLD = "#E9BE4F";

/** Camera flashes in the crowd: where (left %, top %) and when (s) each first goes off. */
const FLASHES: Array<[number, number, number]> = [
    [13, 44, 0.8],
    [29, 31, 3.4],
    [44, 52, 5.9],
    [61, 36, 2.1],
    [77, 49, 4.6],
    [89, 33, 6.4],
];

/**
 * The stadium behind the stage, all drawn in CSS: the roof and floodlights, the stands with the
 * crowd's lights, the boards round the pitch, and the pitch. Decoration only.
 */
function StadiumBackdrop() {
    return (
        <div className="rk-arena" aria-hidden>
            <span className="rk-arena__stands" />
            <span className="rk-arena__roof" />
            <span className="rk-arena__boards" />
            <span className="rk-arena__pitch" />
            <span className="rk-arena__beam rk-arena__beam--l" />
            <span className="rk-arena__beam rk-arena__beam--r" />
            <span className="rk-arena__lamp rk-arena__lamp--l" />
            <span className="rk-arena__lamp rk-arena__lamp--r" />
            {FLASHES.map(([left, top, delay], i) => (
                <span key={i} className="rk-arena__flash" style={{ left: `${left}%`, top: `${top}%`, animationDelay: `${delay}s` }} />
            ))}
            <span className="rk-arena__haze" />
        </div>
    );
}

/**
 * A podium photo: the player's picture in a ring of their place's metal; their initials when
 * there is no picture or it fails to load; a silhouette for a place nobody holds yet.
 */
function PodiumFace({ src, name }: { src?: string; name?: string }) {
    const [broken, setBroken] = useState<string>();
    const shown = src && src !== broken ? src : undefined;
    return (
        <span className="rk-hp__face">
            {shown ? (
                <img src={shown} alt="" draggable={false} decoding="async" onError={() => setBroken(shown)} />
            ) : (
                <span>{name ? initials(name) : <UserOutlined />}</span>
            )}
        </span>
    );
}

/**
 * One place on the podium, filled or not yet: the photo in a laurel wreath with the place on a
 * medal under it, then the pedestal: a navy drum on the place's metal, the winner's on a tall
 * gold drum.
 */
function Place({
    position,
    row,
    photo,
    state,
    onPlayer,
}: {
    position: number;
    row: IRankingRow | null;
    photo?: string;
    state: HeroState;
    onPlayer: (playerId: number) => void;
}) {
    const winner = position === 1;
    const points = row ? (
        <span className="rk-hp__pts">
            <strong>{row.points}</strong> {row.points === 1 ? "Point" : "Points"}
            {row.tied && state !== "final" && <span className="rk-tie">Level</span>}
        </span>
    ) : (
        <span className="rk-hp__pts">–</span>
    );
    const inner = (
        <>
            <span className="rk-hp__photo">
                {winner && <span className="rk-hp__aura" aria-hidden />}
                <Wreath metal={position - 1} className="rk-hp__wreath" />
                <PodiumFace src={photo} name={row?.playerName} />
                <span className="rk-hp__badge" aria-hidden>
                    {position}
                </span>
            </span>
            {/* Second and third: name and points on the navy, a band of metal under it. The winner:
                the name on the navy, the points on a tall gold drum. */}
            <span className="rk-hp__plate">
                <b>{row ? row.playerName : "Nobody yet"}</b>
                {!winner && points}
            </span>
            <span className="rk-hp__body">
                {winner && <span className="rk-hp__shine" aria-hidden />}
                {winner && points}
            </span>
        </>
    );

    if (!row) {
        return (
            <div className={`rk-hp rk-hp--${position} rk-hp--vacant`} role="group" aria-label={`${position}. Nobody yet`}>
                {inner}
            </div>
        );
    }
    return (
        <button
            type="button"
            className={`rk-hp rk-hp--${position}`}
            disabled={row.playerId == null}
            onClick={() => row.playerId != null && onPlayer(row.playerId)}
            title={statLine(row)}
            aria-label={`${position}. ${row.playerName}, ${pointsText(row.points)}: ${statLine(row)}`}
        >
            {inner}
        </button>
    );
}

/**
 * Player of the Month as an award night: the title under a crown, the month on a ribbon, and the
 * three best on a podium in a floodlit stadium, the leader in the middle. While the month runs it
 * is the race so far.
 */
export default function PotmHero({ podium, photos, onPlayer, aside, asideWideOnly, ribbon, footer, compact, decor, backdrop }: Props) {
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
            className={`rk-hero${aside ? " rk-hero--aside" : ""}${aside && asideWideOnly ? " rk-hero--aside-wide" : ""}${ribbon ? " rk-hero--ribbon" : ""}${compact ? " rk-hero--compact" : ""}${backdrop ? " rk-hero--photo" : ""}`}
            aria-label={`Player of the Month, ${monthLabel(month)}`}
        >
            {backdrop ? <img className="rk-hero__backdrop" src={backdrop} alt="" aria-hidden draggable={false} /> : <StadiumBackdrop />}
            <div className="rk-hero__stage">
                {ribbon && (
                    <div className="rk-hero__ribbon" aria-hidden>
                        <div className="rk-hero__ribbon-in">
                            <span className="rk-hero__ribbon-cup">
                                <Laurel side="left" height={58} color={RIBBON_GOLD} className="rk-hero__ribbon-laurel" />
                                <TrophyIcon className="rk-hero__ribbon-trophy" />
                                <Laurel side="right" height={58} color={RIBBON_GOLD} className="rk-hero__ribbon-laurel" />
                            </span>
                            <b>Player of the Month</b>
                            <span className="rk-hero__ribbon-sub">{state === "final" ? "Top 3 Performers" : "Top 3 So Far"}</span>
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

                    {empty && (
                        <p className="rk-hero__empty">No completed matches this month yet. The race starts with the first one.</p>
                    )}
                    {/* Second on the left, the winner in the middle, third on the right (CSS order). An
                        empty month keeps the stage, its places waiting. */}
                    <div className={`rk-hero__podium${empty ? " rk-hero__podium--empty" : ""}`}>
                        {places.map((row, i) => (
                            <Place
                                key={i + 1}
                                position={i + 1}
                                row={row}
                                photo={row?.playerId != null ? photos[row.playerId] : undefined}
                                state={state}
                                onPlayer={onPlayer}
                            />
                        ))}
                        {decor && (
                            <>
                                <img className="rk-hero__ball" src={matchBall} alt="" aria-hidden draggable={false} />
                                <CornerFlag className="rk-hero__flag" />
                            </>
                        )}
                    </div>
                </div>

                {aside && <div className="rk-hero__aside">{aside}</div>}
                {/* Bottom right of the stage: under the side panel where there is one, else under the podium. */}
                {footer && <div className="rk-hero__foot">{footer}</div>}
            </div>
        </section>
    );
}
