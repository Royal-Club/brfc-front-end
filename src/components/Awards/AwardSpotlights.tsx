import React, { ReactNode } from "react";
import { Spin } from "antd";
import { TrophyFilled } from "@ant-design/icons";
import { useGetPeriodAwardsQuery, useGetRecentMotmQuery } from "../../state/features/points/pointsSlice";
import { AwardPeriod, IPeriodAward, IRankingRow, IRecentMotm } from "../../state/features/points/pointsTypes";
import { getMatchDateParts, parseServerDate } from "../../utils/matchTime";
import { clubMonthOf, currentClubMonth } from "../Rankings/pointsUtils";
import { AwardArt, ArtScene } from "../Rankings/SportArt";
import { BallIcon, BootIcon, ScoreboardIcon } from "../Rankings/SportIcons";
import AwardBadge from "./AwardBadge";
import { dayHeading, weekLabel } from "./awardDates";
import "./AwardSpotlights.css";

type Photos = Record<number, string | undefined>;

/** The match days the dashboard asks for: the Day card's and the award history's, one request. */
export const RECENT_DAYS = 6;

/** "Fri 11 Dec 2026" for a day, "7–13 Dec 2026" for a week. */
export const periodLabel = (award: Pick<IPeriodAward, "period" | "firstDay" | "lastDay">) =>
    award.period === "WEEK" ? weekLabel(award.firstDay, award.lastDay) : dayHeading(award.firstDay);

/** The month a period's points belong to, for the player's points page. */
export const monthOf = (award: Pick<IPeriodAward, "firstDay">) => award.firstDay.slice(0, 7);

/** A number and what it counts, with its icon if it has one: "⚽ 3 Goals". */
function Stat({ icon, value, one, many }: { icon?: ReactNode; value: number; one: string; many?: string }) {
    return (
        <span className="as__stat">
            {icon}
            <b>{value}</b> {value === 1 ? one : (many ?? `${one}s`)}
        </span>
    );
}

const GOALS = <BallIcon className="as__ic as__ic--ball" />;
const ASSISTS = <BootIcon className="as__ic as__ic--boot" />;
const MATCH = <ScoreboardIcon className="as__ic" />;

/** How big the winner's badge is drawn on a card. */
const BADGE_SIZE = 96;

/**
 * One award as a card: its name over the winner's badge, when it was won, who won it and the
 * numbers that won it, with a picture of the moment behind the right side.
 */
function Spotlight({
    title,
    tone,
    scene,
    loading,
    error,
    empty,
    children,
}: {
    title: string;
    tone: "gold" | "blue" | "amber";
    scene: ArtScene;
    loading: boolean;
    error: boolean;
    /** Shown when there is nothing to award yet; null when there is. */
    empty: string | null;
    children?: ReactNode;
}) {
    return (
        <section className={`as as--${tone}`} aria-label={title}>
            <AwardArt scene={scene} />
            <div className="as__head">
                <TrophyFilled className="as__cup" aria-hidden />
                <h2>{title}</h2>
            </div>
            {loading ? (
                <div className="as__empty">
                    <Spin size="small" />
                </div>
            ) : error ? (
                <div className="as__empty">Couldn't load the {title}.</div>
            ) : empty ? (
                <div className="as__empty">{empty}</div>
            ) : (
                <div className="as__body">{children}</div>
            )}
        </section>
    );
}

/** Live while one of its matches is played; still running until what is left of it is played. */
function PeriodState({ award, pending }: { award: IPeriodAward; pending: string }) {
    if (award.decided) return null;
    if (award.live)
        return (
            <span className="as__state as__state--live">
                <span className="as__dot" aria-hidden /> Live
            </span>
        );
    return (
        <span className="as__state" title={pending}>
            In progress
        </span>
    );
}

/** The winners' names, each opening their points; joint winners share the card. */
function Names({ rows, onOpen }: { rows: Array<Pick<IRankingRow, "playerId" | "playerName">>; onOpen: (playerId: number) => void }) {
    return (
        <span className="as__names">
            {rows.map((row, i) => (
                <React.Fragment key={row.playerId ?? row.playerName}>
                    {i > 0 && <span className="as__amp"> & </span>}
                    <button
                        type="button"
                        className="as__name"
                        disabled={row.playerId == null}
                        onClick={() => row.playerId != null && onOpen(row.playerId)}
                    >
                        {row.playerName}
                    </button>
                </React.Fragment>
            ))}
        </span>
    );
}

const PERIODS: Record<
    AwardPeriod,
    { title: string; badge: string; tag: string; tone: "gold" | "blue"; scene: ArtScene; pending: string; empty: string; limit: number }
> = {
    DAY: {
        title: "Player of the Day",
        badge: "PLAYER_OF_THE_DAY",
        tag: "Day",
        tone: "gold",
        scene: "strike",
        pending: "Decided after the day's last match",
        empty: "No completed match day yet.",
        limit: RECENT_DAYS,
    },
    WEEK: {
        title: "Player of the Week",
        badge: "PLAYER_OF_THE_WEEK",
        tag: "Week",
        tone: "blue",
        scene: "salute",
        pending: "Decided when the week ends",
        empty: "No completed week yet.",
        limit: 1,
    },
};

/** The latest Player of the Day or of the Week. */
function PeriodSpotlight({ period, photos, onPlayer }: { period: AwardPeriod; photos: Photos; onPlayer: (playerId: number, month: string) => void }) {
    const meta = PERIODS[period];
    const { data, isLoading, isError } = useGetPeriodAwardsQuery({ period, limit: meta.limit });
    const latest = data?.[0];
    const winners = latest?.winners ?? [];
    const sole = winners.length === 1 ? winners[0] : null;
    const first = winners[0];

    return (
        <Spotlight
            title={meta.title}
            tone={meta.tone}
            scene={meta.scene}
            loading={isLoading}
            error={isError}
            empty={!latest || !first ? meta.empty : null}
        >
            {latest && first && (
                <>
                    {/* The winner on the badge; joint winners share the plain one. */}
                    <AwardBadge
                        type={meta.badge}
                        label={meta.title}
                        tag={meta.tag}
                        size={BADGE_SIZE}
                        portrait={sole?.playerId != null ? { src: photos[sole.playerId], name: sole.playerName } : undefined}
                        decorative
                    />
                    <div className="as__who">
                        <span className="as__when">
                            {periodLabel(latest)}
                            <PeriodState award={latest} pending={meta.pending} />
                        </span>
                        <span className="as__line">
                            <Names rows={winners} onOpen={(id) => onPlayer(id, monthOf(latest))} />
                            {winners.length > 1 && <span className="rk-tie">Shared</span>}
                        </span>
                        {/* A day is told by what was done in it; a week by the points it added up to. */}
                        <span className="as__stats">
                            {period === "WEEK" ? (
                                <>
                                    <Stat value={first.points} one="Pt" many="Pts" />
                                    <Stat value={first.goals} one="Goal" />
                                    <Stat value={first.assists} one="Assist" />
                                </>
                            ) : (
                                <>
                                    <Stat icon={GOALS} value={first.goals} one="Goal" />
                                    <Stat icon={ASSISTS} value={first.assists} one="Assist" />
                                    <Stat icon={MATCH} value={first.matches} one="Match" many="Matches" />
                                </>
                            )}
                        </span>
                    </div>
                </>
            )}
        </Spotlight>
    );
}

/** "Royal Blue 4–2 Royal Gold", penalties after the score when the match went to them. */
export const scoreLine = (m: IRecentMotm) => {
    const pens = m.teamPenalties != null && m.opponentPenalties != null ? ` (${m.teamPenalties}–${m.opponentPenalties} pens)` : "";
    return `${m.teamName} ${m.teamScore}–${m.opponentScore}${pens}${m.opponentName ? ` ${m.opponentName}` : ""}`;
};

/** "Won 4–2", from the winner's side; "Drew 1–1 (4–3 p)" when it went to penalties. */
export const resultLine = (m: IRecentMotm) => {
    const verb = m.teamScore > m.opponentScore ? "Won" : m.teamScore < m.opponentScore ? "Lost" : "Drew";
    const pens = m.teamPenalties != null && m.opponentPenalties != null ? ` (${m.teamPenalties}–${m.opponentPenalties} p)` : "";
    return `${verb} ${m.teamScore}–${m.opponentScore}${pens}`;
};

/** "Wed, 9 Dec 2026" on the club clock, the form the other award cards date themselves in. */
export const matchDayLabel = (matchDate: string) => {
    const p = getMatchDateParts(matchDate);
    return p ? `${p.weekday}, ${Number(p.day)} ${p.month} ${p.year}` : "";
};

/** The Man of the Match of the latest completed match. */
function MotmSpotlight({ photos, onPlayer }: { photos: Photos; onPlayer: (playerId: number, month: string) => void }) {
    const { data, isLoading, isError } = useGetRecentMotmQuery({ limit: 1 });
    const motm = data?.[0];
    const played = motm ? parseServerDate(motm.matchDate) : null;
    const month = played ? clubMonthOf(played) : currentClubMonth();

    return (
        <Spotlight
            title="Man of the Match"
            tone="amber"
            scene="net"
            loading={isLoading}
            error={isError}
            empty={motm ? null : "No Man of the Match decided yet."}
        >
            {motm && (
                <>
                    <AwardBadge
                        type="MAN_OF_THE_MATCH"
                        label="Man of the Match"
                        tag="MOTM"
                        ribbon="amber"
                        size={BADGE_SIZE}
                        portrait={{ src: photos[motm.playerId], name: motm.playerName }}
                        decorative
                    />
                    <div className="as__who">
                        <span className="as__when">{matchDayLabel(motm.matchDate)}</span>
                        <span className="as__line">
                            <Names rows={[motm]} onOpen={(id) => onPlayer(id, month)} />
                        </span>
                        <span className="as__stats">
                            <Stat icon={GOALS} value={motm.goals} one="Goal" />
                            <Stat icon={ASSISTS} value={motm.assists} one="Assist" />
                            <span
                                className="as__stat"
                                title={[scoreLine(motm), motm.tournamentName].filter(Boolean).join(" · ")}
                            >
                                {MATCH}
                                <span className="rk-sr">{scoreLine(motm)}: </span>
                                <b aria-hidden>{resultLine(motm)}</b>
                            </span>
                        </span>
                    </div>
                </>
            )}
        </Spotlight>
    );
}

interface Props {
    photos: Photos;
    /** Opens the player's points, at the month the award was won in. */
    onPlayer: (playerId: number, month: string) => void;
}

/**
 * The latest awards side by side: Player of the Day, Player of the Week and the latest Man of the
 * Match, each the winner on their badge with the numbers that won it.
 */
export default function AwardSpotlights({ photos, onPlayer }: Props) {
    return (
        <div className="as-row">
            <PeriodSpotlight period="DAY" photos={photos} onPlayer={onPlayer} />
            <PeriodSpotlight period="WEEK" photos={photos} onPlayer={onPlayer} />
            <MotmSpotlight photos={photos} onPlayer={onPlayer} />
        </div>
    );
}
