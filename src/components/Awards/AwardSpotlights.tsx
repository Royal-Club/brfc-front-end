import React, { ReactNode } from "react";
import { Spin } from "antd";
import { OrderedListOutlined, RightOutlined, TrophyFilled } from "@ant-design/icons";
import { useGetLatestDayMotmQuery, useGetPeriodAwardsQuery } from "../../state/features/points/pointsSlice";
import { AwardPeriod, IMatchDayMatch, IPeriodAward, IRankingRow, IRecentMotm } from "../../state/features/points/pointsTypes";
import { parseServerDate } from "../../utils/matchTime";
import { Face } from "../Rankings/RankingRows";
import { andList, clubMonthOf, currentClubMonth } from "../Rankings/pointsUtils";
import { AwardArt, ArtScene } from "../Rankings/SportArt";
import { BallIcon, BootIcon, ScoreboardIcon } from "../Rankings/SportIcons";
import AwardBadge from "./AwardBadge";
import { dayHeading, weekLabel } from "./awardDates";
import type { RankingTarget } from "./PeriodRanking";
import "./AwardSpotlights.css";

type Photos = Record<number, string | undefined>;

/** The match days the dashboard asks for: the Day card's and the award history's, one request. Ten
   fill the award history beside the leaderboard. */
export const RECENT_DAYS = 10;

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
    action,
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
    /** Beside the title. */
    action?: ReactNode;
    children?: ReactNode;
}) {
    return (
        <section className={`as as--${tone}${list ? " as--list" : ""}`} aria-label={title}>
            <AwardArt scene={scene} />
            <div className="as__head">
                <TrophyFilled className="as__cup" aria-hidden />
                <h2>{title}</h2>
                {action}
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
export function PeriodState({ state, pending }: { state: Pick<IPeriodAward, "decided" | "live">; pending: string }) {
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

/** Each period's award: its card, and the title of its whole ranking. */
export const PERIODS: Record<
    AwardPeriod,
    {
        title: string;
        ranking: string;
        badge: string;
        tag: string;
        tone: "gold" | "blue";
        scene: ArtScene;
        pending: string;
        empty: string;
        limit: number;
    }
> = {
    DAY: {
        title: "Player of the Day",
        ranking: "Day Ranking",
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
        ranking: "Week Ranking",
        badge: "PLAYER_OF_THE_WEEK",
        tag: "Week",
        tone: "blue",
        scene: "salute",
        pending: "Decided when the week ends",
        empty: "No completed week yet.",
        limit: 1,
    },
};

/** The points a period was won with, beside the winner's name: joint winners are level on them. */
const Points = ({ points }: { points: number }) => (
    <span className="as__pts">
        <b>{points}</b> {Math.abs(points) === 1 ? "pt" : "pts"}
    </span>
);

/** The latest Player of the Day or of the Week, with the way to everyone's place in it. */
function PeriodSpotlight({ period, photos, onPlayer, onRanking }: { period: AwardPeriod } & Omit<Props, "onMatch">) {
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
            action={
                // Beside the title, clear of the picture: everyone's place in the period.
                latest &&
                first && (
                    <button
                        type="button"
                        className="as__more"
                        onClick={() => onRanking({ period, day: latest.firstDay, days: (data ?? []).map((p) => p.firstDay) })}
                        aria-label={meta.ranking}
                        title={`${meta.ranking}: everyone's points`}
                    >
                        <OrderedListOutlined aria-hidden /> Ranking <RightOutlined className="as__more-go" aria-hidden />
                    </button>
                )
            }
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
                            <Points points={first.points} />
                            {winners.length > 1 && <span className="rk-tie">Shared</span>}
                        </span>
                        <span className="as__stats">
                            <Stat icon={GOALS} value={first.goals} one="Goal" />
                            <Stat icon={ASSISTS} value={first.assists} one="Assist" />
                            <Stat icon={MATCH} value={first.matches} one="Match" many="Matches" />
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
export const matchLabel = (m: { matchOrder: number | null }) => (m.matchOrder ? `Match ${m.matchOrder}` : null);

/** "1 match", "6 matches". */
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** The month a match's points belong to, for the player's points page. */
const monthOfMatch = (m: IRecentMotm) => {
    const played = parseServerDate(m.matchDate);
    return played ? clubMonthOf(played) : currentClubMonth();
};

/** "1–1", with the shootout after it: "1–1 (4–3 p)". From the home side. */
export const dayScore = (m: IMatchDayMatch) => {
    const pens = m.homePenalties != null && m.awayPenalties != null ? ` (${m.homePenalties}–${m.awayPenalties} p)` : "";
    return `${m.homeScore}–${m.awayScore}${pens}`;
};

/** "Royal Blue 1–1 Royal Gold". */
export const dayScoreLine = (m: IMatchDayMatch) => `${m.homeTeamName} ${dayScore(m)} ${m.awayTeamName}`;

/** The match's number on a tab across the foot of the face. */
const OrderTag = ({ order }: { order: number | null }) =>
    order ? (
        <span className="as__order" aria-hidden>
            M{order}
        </span>
    ) : null;

/**
 * One match of the day on the card, wherever its Man of the Match stands:
 * <ul>
 *     <li>decided: the winner's face, name and the result from their side; opens their points;</li>
 *     <li>shared: the faces of everyone sharing it, their names and the score; opens the match;</li>
 *     <li>waiting for a pick, or nobody to choose from: a blank face and the score; opens the match,
 *     where whoever runs matches makes the pick.</li>
 * </ul>
 * The teams, the score and the tournament are on hover.
 */
function DayMatchTile({
    match,
    photos,
    onPlayer,
    onMatch,
}: {
    match: IMatchDayMatch;
    photos: Photos;
    onPlayer: (playerId: number, month: string) => void;
    onMatch: (matchId: number) => void;
}) {
    const label = matchLabel(match);
    const of = label ? `of ${label}` : "of the Match";
    const [sole] = match.winners;
    const shared = match.winners.length > 1;

    if (sole && !shared) {
        const numbers = `${plural(sole.goals, "goal", "goals")}, ${plural(sole.assists, "assist", "assists")}`;
        return (
            <li className="as__pick-item">
                <button
                    type="button"
                    className="as__pick"
                    onClick={() => onPlayer(sole.playerId, monthOfMatch(sole))}
                    aria-label={`${sole.playerName}, Man ${of}: ${scoreLine(sole)}`}
                    title={[label, scoreLine(sole), numbers, sole.tournamentName].filter(Boolean).join(" · ")}
                >
                    <span className="as__face">
                        <Face src={photos[sole.playerId]} name={sole.playerName} size={36} />
                        <OrderTag order={match.matchOrder} />
                    </span>
                    <span className="as__pick-name">{sole.playerName}</span>
                    <span className="as__pick-result">{resultLine(sole)}</span>
                </button>
            </li>
        );
    }

    const names = andList(match.winners.map((w) => w.playerName));
    const waiting = match.status === "TIE_PENDING";
    const state = shared ? names : waiting ? "Decision needed" : "No players";
    const spoken = shared
        ? `${names} share Man ${of}: ${dayScoreLine(match)}`
        : waiting
          ? `Man ${of} not decided yet, players level: ${dayScoreLine(match)}`
          : `No Man ${of}, nobody on the team sheets: ${dayScoreLine(match)}`;
    return (
        <li className="as__pick-item">
            <button
                type="button"
                className={`as__pick${shared ? " as__pick--shared" : " as__pick--open"}`}
                onClick={() => onMatch(match.matchId)}
                aria-label={spoken}
                title={[label, dayScoreLine(match), shared ? `Shared by ${names}` : state, match.tournamentName].filter(Boolean).join(" · ")}
            >
                <span className={`as__face${shared ? " as__face--shared" : " as__face--open"}`}>
                    {shared ? (
                        match.winners.slice(0, 3).map((w) => <Face key={w.playerId} src={photos[w.playerId]} name={w.playerName} size={32} />)
                    ) : (
                        <span className="as__blank" aria-hidden>
                            {waiting ? "?" : "–"}
                        </span>
                    )}
                    <OrderTag order={match.matchOrder} />
                </span>
                <span className={`as__pick-name${waiting ? " as__pick-name--waiting" : ""}`}>{state}</span>
                <span className="as__pick-result">{shared ? `Shared · ${dayScore(match)}` : dayScore(match)}</span>
            </button>
        </li>
    );
}

/**
 * Every match of the latest match day with its Man of the Match, in the order they were played:
 * a session plays several matches and each has its own, so the ones still waiting for a pick are
 * shown too.
 */
function MotmSpotlight({ photos, onPlayer, onMatch }: Omit<Props, "onRanking">) {
    const { data: day, isLoading, isError } = useGetLatestDayMotmQuery();
    const matches = day?.matches ?? [];
    const waiting = matches.filter((m) => m.status === "TIE_PENDING").length;

    return (
        <Spotlight
            title="Men of the Match"
            tone="amber"
            scene="net"
            loading={isLoading}
            error={isError}
            empty={day && matches.length > 0 ? null : "No completed match day yet."}
            list
        >
            {day && (
                <div className="as__day">
                    <span className="as__when">
                        {dayHeading(day.day)} · {plural(matches.length, "match", "matches")}
                        {waiting > 0 && <span className="as__awaiting"> · {waiting} to be decided</span>}
                        <PeriodState state={day} pending="More of the day's matches to play" />
                    </span>
                    <ol className="as__picks" aria-label="Each match's Man of the Match">
                        {matches.map((match) => (
                            <DayMatchTile key={match.matchId} match={match} photos={photos} onPlayer={onPlayer} onMatch={onMatch} />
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
    /** Opens a match's page: its Man of the Match in full, and the pick for whoever runs matches. */
    onMatch: (matchId: number) => void;
    /** Opens a day's or a week's whole ranking. */
    onRanking: (target: RankingTarget) => void;
}

/**
 * The latest awards side by side: Player of the Day and Player of the Week, each the winner on their
 * badge with the points and numbers that won it and a way to everyone's place, and the latest match
 * day's Men of the Match, one per match.
 */
export default function AwardSpotlights({ photos, onPlayer, onMatch, onRanking }: Props) {
    return (
        <div className="as-row">
            <PeriodSpotlight period="DAY" photos={photos} onPlayer={onPlayer} onRanking={onRanking} />
            <PeriodSpotlight period="WEEK" photos={photos} onPlayer={onPlayer} onRanking={onRanking} />
            <MotmSpotlight photos={photos} onPlayer={onPlayer} onMatch={onMatch} />
        </div>
    );
}
