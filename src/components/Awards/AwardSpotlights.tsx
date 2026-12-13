import React, { ReactNode } from "react";
import { Spin } from "antd";
import { TrophyFilled } from "@ant-design/icons";
import { useGetLatestDayMotmQuery, useGetPeriodAwardsQuery } from "../../state/features/points/pointsSlice";
import { AwardPeriod, IPeriodAward, IRankingRow, IRecentMotm } from "../../state/features/points/pointsTypes";
import { parseServerDate } from "../../utils/matchTime";
import { Face } from "../Rankings/RankingRows";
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
    list,
    children,
}: {
    title: string;
    tone: "gold" | "blue" | "amber";
    scene: ArtScene;
    loading: boolean;
    error: boolean;
    /** Shown when there is nothing to award yet; null when there is. */
    empty: string | null;
    /** Several winners across the card rather than one beside a badge: the picture steps back behind them. */
    list?: boolean;
    children?: ReactNode;
}) {
    return (
        <section className={`as as--${tone}${list ? " as--list" : ""}`} aria-label={title}>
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
function PeriodState({ state, pending }: { state: Pick<IPeriodAward, "decided" | "live">; pending: string }) {
    if (state.decided) return null;
    if (state.live)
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
                            <PeriodState state={latest} pending={meta.pending} />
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

/** "Match 3", or null for a match without a number. */
export const matchLabel = (m: Pick<IRecentMotm, "matchOrder">) => (m.matchOrder ? `Match ${m.matchOrder}` : null);

/** "1 match", "6 matches". */
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The month a match's points belong to, for the player's points page. */
const monthOfMatch = (m: IRecentMotm) => {
    const played = parseServerDate(m.matchDate);
    return played ? clubMonthOf(played) : currentClubMonth();
};

/**
 * One match's Man of the Match on the day's card: their face tagged with the match's number, their
 * name and the result from their side. The teams, their numbers and the tournament are on hover.
 */
function MatchMotm({ motm, photo, onOpen }: { motm: IRecentMotm; photo?: string; onOpen: () => void }) {
    const label = matchLabel(motm);
    const numbers = `${plural(motm.goals, "goal", "goals")}, ${plural(motm.assists, "assist", "assists")}`;
    return (
        <li className="as__pick-item">
            <button
                type="button"
                className="as__pick"
                onClick={onOpen}
                aria-label={`${motm.playerName}, Man of ${label ?? "the Match"}: ${scoreLine(motm)}`}
                title={[label, scoreLine(motm), numbers, motm.tournamentName].filter(Boolean).join(" · ")}
            >
                <span className="as__face">
                    <Face src={photo} name={motm.playerName} size={36} />
                    {motm.matchOrder ? (
                        <span className="as__order" aria-hidden>
                            M{motm.matchOrder}
                        </span>
                    ) : null}
                </span>
                <span className="as__pick-name">{motm.playerName}</span>
                <span className="as__pick-result">{resultLine(motm)}</span>
            </button>
        </li>
    );
}

/**
 * Every Man of the Match of the latest match day, one for each match in the order they were played:
 * a session plays several matches, and each has its own.
 */
function MotmSpotlight({ photos, onPlayer }: { photos: Photos; onPlayer: (playerId: number, month: string) => void }) {
    const { data: day, isLoading, isError } = useGetLatestDayMotmQuery();
    const men = day?.menOfTheMatch ?? [];
    const awaiting = day ? Math.max(0, day.matchesCounted - men.length) : 0;

    return (
        <Spotlight
            title="Men of the Match"
            tone="amber"
            scene="net"
            loading={isLoading}
            error={isError}
            empty={day && men.length > 0 ? null : "No Man of the Match decided yet."}
            list
        >
            {day && (
                <div className="as__day">
                    <span className="as__when">
                        {dayHeading(day.day)} · {plural(day.matchesCounted, "match", "matches")}
                        {awaiting > 0 && <span className="as__awaiting"> · {awaiting} awaiting a pick</span>}
                        <PeriodState state={day} pending="More of the day's matches to play" />
                    </span>
                    <ol className="as__picks" aria-label="Each match's Man of the Match">
                        {men.map((motm) => (
                            <MatchMotm
                                key={motm.matchId}
                                motm={motm}
                                photo={photos[motm.playerId]}
                                onOpen={() => onPlayer(motm.playerId, monthOfMatch(motm))}
                            />
                        ))}
                    </ol>
                </div>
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
 * The latest awards side by side: Player of the Day and Player of the Week, each the winner on their
 * badge with the numbers that won it, and the latest match day's Men of the Match, one per match.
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
