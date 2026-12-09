import React from "react";
import { ArrowRightOutlined, RiseOutlined } from "@ant-design/icons";
import { IRankingRow } from "../../state/features/points/pointsTypes";
import { HeroPodium } from "./PotmHero";
import { Face } from "./RankingRows";

type Photos = Record<number, string | undefined>;

const CHASERS = 5;

/**
 * Beside the podium: the next few players and how far each is behind third place, so the race
 * reads at a glance. The signed-in player is added at the end when they are further down.
 */
export default function PodiumChase({
    podium,
    rows,
    photos,
    meId,
    onPlayer,
    onFullRanking,
}: {
    podium: HeroPodium;
    rows: IRankingRow[];
    photos: Photos;
    meId?: number;
    onPlayer: (playerId: number) => void;
    onFullRanking: () => void;
}) {
    const placed = podium.places.filter((p): p is IRankingRow => p !== null);
    const onPodium = new Set(placed.map((p) => p.playerId));
    const third = placed.length ? placed[placed.length - 1].points : 0;
    const rest = rows.filter((r) => !onPodium.has(r.playerId));
    const shown = rest.slice(0, CHASERS);
    const me =
        meId != null && !onPodium.has(meId) && !shown.some((r) => r.playerId === meId) ? rest.find((r) => r.playerId === meId) : undefined;
    const lines = me ? [...shown, me] : shown;

    return (
        <section className="rk-panel rk-glass" aria-label={podium.state === "final" ? "Just off the podium" : "Chasing the podium"}>
            <div className="rk-phead">
                <RiseOutlined className="rk-gold" aria-hidden />
                <h2>{podium.state === "final" ? "Just off the podium" : "Chasing the podium"}</h2>
            </div>
            {lines.length === 0 ? (
                <p className="rk-note" style={{ paddingBottom: 12 }}>
                    {placed.length ? "Nobody else has played this month yet." : "The race starts with the first completed match."}
                </p>
            ) : (
                <ol className="rk-chase">
                    {lines.map((r) => {
                        const gap = third - r.points;
                        return (
                            <li key={`${r.playerId ?? r.playerName}-${r.position}`} className={r === me ? "is-gap" : undefined}>
                                <button
                                    type="button"
                                    className={r.playerId != null && r.playerId === meId ? "is-me" : undefined}
                                    disabled={r.playerId == null}
                                    onClick={() => r.playerId != null && onPlayer(r.playerId)}
                                    aria-label={`${r.rank}. ${r.playerName}, ${r.points} points, ${gap > 0 ? `${gap} behind third place` : "level with third place"}`}
                                >
                                    <span className="rk-chase__n">{r.rank}</span>
                                    <Face src={r.playerId != null ? photos[r.playerId] : undefined} name={r.playerName} size={26} />
                                    <b>{r.playerName}</b>
                                    <strong>{r.points}</strong>
                                    <small>{gap > 0 ? `−${gap}` : "Level"}</small>
                                </button>
                            </li>
                        );
                    })}
                </ol>
            )}
            <div className="rk-award__foot">
                <span>Points behind 3rd place</span>
                <button type="button" className="rk-link" onClick={onFullRanking}>
                    Full ranking <ArrowRightOutlined />
                </button>
            </div>
        </section>
    );
}
