import React from "react";
import { Tooltip } from "antd";
import { AimOutlined, InfoCircleOutlined } from "@ant-design/icons";
import { IRankingRow } from "../../state/features/points/pointsTypes";
import { HeroPodium } from "./PotmHero";
import { Face } from "./RankingRows";
import { MEDAL_COLOR } from "./pointsUtils";

type Photos = Record<number, string | undefined>;

/** The players under the leader shown: second, third and fourth. */
const CHASERS = 3;

/** Each chaser's bar in its own colour, as on the stage: the second's green, the third's gold, then blue. */
const BAR = ["#2BD47A", "#F2B33D", "#3D8BFF"];

/**
 * Beside the podium: the players behind the leader, each with a bar of their points against the
 * leader's and how many they are short of first place. The signed-in player is added at the end
 * when they are further down.
 */
export default function PodiumChase({
    podium,
    rows,
    photos,
    meId,
    onPlayer,
}: {
    podium: HeroPodium;
    rows: IRankingRow[];
    photos: Photos;
    meId?: number;
    onPlayer: (playerId: number) => void;
}) {
    const leader = rows[0];
    const rest = rows.slice(1);
    const shown = rest.slice(0, CHASERS);
    const me = meId != null && leader?.playerId !== meId && !shown.some((r) => r.playerId === meId) ? rest.find((r) => r.playerId === meId) : undefined;
    const lines = me ? [...shown, me] : shown;
    const title = podium.state === "final" ? "Behind the winner" : "Chasing the Podium";

    return (
        <section className="rk-panel rk-glass rk-chase-panel" aria-label={title}>
            <div className="rk-phead">
                <AimOutlined className="rk-gold" aria-hidden />
                <h2>{title}</h2>
                <span className="rk-phead__meta">
                    <Tooltip title="Each bar is a player's points against the leader's; the number under it is how many they are short of first place." color="#0E1830">
                        <InfoCircleOutlined className="rk-chase-panel__info" aria-label="How to read this" tabIndex={0} />
                    </Tooltip>
                </span>
            </div>
            {lines.length === 0 ? (
                <p className="rk-note" style={{ paddingBottom: 12 }}>
                    {leader ? "Nobody else has played this month yet." : "The race starts with the first completed match."}
                </p>
            ) : (
                <ol className="rk-chase">
                    {lines.map((r, i) => {
                        const gap = Math.max(0, (leader?.points ?? 0) - r.points);
                        const share = leader?.points ? Math.max(0.04, Math.min(1, r.points / leader.points)) : 0;
                        return (
                            <li key={`${r.playerId ?? r.playerName}-${r.position}`} className={r === me ? "is-gap" : undefined}>
                                <button
                                    type="button"
                                    className={r.playerId != null && r.playerId === meId ? "is-me" : undefined}
                                    disabled={r.playerId == null}
                                    onClick={() => r.playerId != null && onPlayer(r.playerId)}
                                    aria-label={`${r.rank}. ${r.playerName}, ${r.points} points, ${gap > 0 ? `${gap} short of first place` : "level with first place"}`}
                                >
                                    <span className="rk-chase__n" style={r.rank <= 3 ? { ["--medal" as string]: MEDAL_COLOR[r.rank - 1] } : undefined}>
                                        {r.rank}
                                    </span>
                                    <Face src={r.playerId != null ? photos[r.playerId] : undefined} name={r.playerName} size={28} />
                                    <span className="rk-chase__race">
                                        <span className="rk-chase__top">
                                            <b>{r.playerName}</b>
                                            <strong>
                                                {r.points} <small>pts</small>
                                            </strong>
                                        </span>
                                        <span className="rk-chase__bottom">
                                            <span className="rk-chase__bar" style={{ ["--bar" as string]: BAR[Math.min(i, BAR.length - 1)] }}>
                                                <span data-testid="chase-bar" style={{ width: `${share * 100}%` }} />
                                            </span>
                                            <em>{gap > 0 ? `+${gap} to #1` : "Level"}</em>
                                        </span>
                                    </span>
                                </button>
                            </li>
                        );
                    })}
                </ol>
            )}
        </section>
    );
}
