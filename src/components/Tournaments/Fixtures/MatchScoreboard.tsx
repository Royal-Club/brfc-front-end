import React from "react";
import { useNavigate } from "react-router-dom";
import {
    ArrowLeftOutlined,
    CalendarOutlined,
    EnvironmentOutlined,
    TrophyOutlined,
} from "@ant-design/icons";
import { IFixture, IMatchEvent } from "../../../state/features/fixtures/fixtureTypes";
import { useGetMatchEventsQuery } from "../../../state/features/fixtures/fixturesSlice";
import {
    formatPenalties,
    getMatchOutcome,
    goalsForTeam,
    OWN_GOAL_LABEL,
    scorerName,
} from "../../../utils/matchResult";
import { formatRelativeDay, getMatchDateParts, serverTime } from "../../../utils/matchTime";
import useMatchClock from "../../../hooks/useMatchClock";
import MatchLivePanel from "./MatchLivePanel";
import MatchEventIcon from "./MatchEventIcon";

/** How each state is named on the page; the tone picks its colour, the label always goes with it. */
const STATUS_INFO: Record<string, { label: string; tone: string }> = {
    SCHEDULED: { label: "Scheduled", tone: "sched" },
    ONGOING: { label: "Live", tone: "live" },
    PAUSED: { label: "Paused", tone: "paused" },
    COMPLETED: { label: "Full time", tone: "done" },
    CANCELLED: { label: "Cancelled", tone: "off" },
};

export const statusInfo = (status: string) => STATUS_INFO[status] ?? { label: status, tone: "off" };

/** "TB" for "Team B", "WW" for "Web Warriors (BU1)". */
export const teamInitials = (name?: string | null): string => {
    const words = (name ?? "").replace(/\(.*?\)/g, " ").split(/\s+/).filter(Boolean);
    if (words.length === 0) return "?";
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
};

/**
 * The minute an event happened in. eventTime is the source of truth, and may have been typed in or
 * corrected; an event from before the server kept it is timed from kick-off to when it was recorded.
 */
export const eventMinute = (event: IMatchEvent, startedAt?: string | null): number => {
    if (event.eventTime !== undefined && event.eventTime !== null) {
        return Math.max(0, Math.floor(Number(event.eventTime) || 0));
    }
    const elapsed = (serverTime(event.createdDate) - serverTime(startedAt)) / 60000;
    return Number.isFinite(elapsed) && elapsed >= 0 ? Math.floor(elapsed) : 0;
};

interface Scorer {
    name: string;
    ownGoal: boolean;
    /** Goals by whoever filled in for the team: listed together, under no player's name. */
    proxy: boolean;
    minutes: number[];
}

/** A scorer's line: a proxy's goals stay apart from any player who happens to share the label. */
const scorerKey = ({ name, ownGoal, proxy }: Pick<Scorer, "name" | "ownGoal" | "proxy">) =>
    `${proxy ? "p" : ""}${ownGoal ? "og" : "g"}:${name}`;

/**
 * One line per scorer with all their minutes; an own goal is listed apart from the player's goals,
 * and a proxy's goals share one line.
 */
const scorersOf = (goals: IMatchEvent[], startedAt?: string | null): Scorer[] => {
    const byScorer = new Map<string, Scorer>();
    goals
        .map((goal) => ({ goal, minute: eventMinute(goal, startedAt) }))
        .sort((a, b) => a.minute - b.minute)
        .forEach(({ goal, minute }) => {
            const ownGoal = goal.eventType === "OWN_GOAL";
            const proxy = !!goal.proxy;
            const name = scorerName(goal);
            const key = scorerKey({ name, ownGoal, proxy });
            const scorer = byScorer.get(key) ?? { name, ownGoal, proxy, minutes: [] };
            scorer.minutes.push(minute);
            byScorer.set(key, scorer);
        });
    return Array.from(byScorer.values());
};

const ScorerList = ({ scorers, side }: { scorers: Scorer[]; side: "home" | "away" }) => (
    <ul className={`mx-scorers mx-scorers--${side}`}>
        {scorers.map((scorer) => (
            <li key={scorerKey(scorer)}>
                <span className={`mx-scorers__name${scorer.proxy ? " is-proxy" : ""}`}>
                    {scorer.name}
                    {scorer.ownGoal && <em> {OWN_GOAL_LABEL}</em>}
                </span>{" "}
                <span className="mx-scorers__min">{scorer.minutes.map((minute) => `${minute}'`).join(", ")}</span>
            </li>
        ))}
    </ul>
);

interface MatchScoreboardProps {
    match: IFixture;
    /** Runs the match: start, pause, resume, complete. */
    isAdmin?: boolean;
    /** May correct a completed match's penalty shootout. */
    isSuperAdmin?: boolean;
    onRefresh?: () => void;
}

/**
 * The match at a glance: competition, when and where on one line; the two sides, the score and the
 * clock; and who scored. Match settings sit on the top line for whoever runs the match.
 */
export default function MatchScoreboard({ match, isAdmin = false, isSuperAdmin = false, onRefresh }: MatchScoreboardProps) {
    const navigate = useNavigate();
    const { data: eventsData } = useGetMatchEventsQuery({ matchId: match.id }, { skip: !match.id });
    const events = eventsData?.content || [];
    const clock = useMatchClock(match);

    const homeScorers = scorersOf(goalsForTeam(events, match.homeTeamId, match.homeTeamId, match.awayTeamId), match.startedAt);
    const awayScorers = scorersOf(goalsForTeam(events, match.awayTeamId, match.homeTeamId, match.awayTeamId), match.startedAt);

    const status = statusInfo(match.matchStatus);
    const when = getMatchDateParts(match.matchDate);
    const penalties = formatPenalties(match);
    const outcome = getMatchOutcome(match);
    const played = match.matchStatus === "ONGOING" || match.matchStatus === "PAUSED" || match.matchStatus === "COMPLETED";
    const home = match.homeTeamScore ?? 0;
    const away = match.awayTeamScore ?? 0;

    const team = (side: "home" | "away") => {
        const name = side === "home" ? match.homeTeamName : match.awayTeamName;
        const lost = outcome != null && outcome !== "DRAW" && outcome !== (side === "home" ? "HOME" : "AWAY");
        return (
            <div className={`mx-team mx-team--${side}${lost ? " is-lost" : ""}`}>
                <span className="mx-crest" aria-hidden="true">{teamInitials(name)}</span>
                <span className="mx-team__name">{name}</span>
            </div>
        );
    };

    let centre: React.ReactNode;
    if (match.matchStatus === "SCHEDULED") {
        centre = (
            <>
                <div className="mx-score__ko">{when?.time ?? "TBC"}</div>
                <div className="mx-score__state">
                    <span className="mx-pill mx-pill--sched">{formatRelativeDay(match.matchDate) || status.label}</span>
                </div>
            </>
        );
    } else if (!played) {
        centre = (
            <>
                <div className="mx-score__ko is-off">v</div>
                <div className="mx-score__state">
                    <span className={`mx-pill mx-pill--${status.tone}`}>{status.label}</span>
                </div>
            </>
        );
    } else {
        centre = (
            <>
                <div className="mx-score__nums" aria-label={`${match.homeTeamName} ${home}, ${match.awayTeamName} ${away}`}>
                    {/* Keyed on the score so a new goal plays the pop again. */}
                    <span key={`h${home}`} className="mx-score__n">{home}</span>
                    <span className="mx-score__dash" aria-hidden="true">–</span>
                    <span key={`a${away}`} className="mx-score__n">{away}</span>
                </div>
                {penalties && <div className="mx-score__pens">{penalties}</div>}
                <div className="mx-score__state">
                    <span className={`mx-pill mx-pill--${status.tone}`}>{status.label}</span>
                    <span className="mx-score__clock" aria-label={`Clock ${clock}`}>{clock}</span>
                </div>
            </>
        );
    }

    return (
        <section className={`mx-board club-rise mx-board--${status.tone}`} aria-label={`${match.homeTeamName} v ${match.awayTeamName}`}>
            <div className="mx-board__bar">
                <button type="button" className="mx-iconbtn" onClick={() => navigate(-1)} aria-label="Back">
                    <ArrowLeftOutlined />
                </button>
                <div className="mx-board__where">
                    <span className="mx-board__comp">
                        <TrophyOutlined />
                        <b>{match.tournamentName}</b>
                        {match.matchOrder != null && <span className="mx-board__no">Match {match.matchOrder}</span>}
                    </span>
                    <span className="mx-board__meta">
                        {when && (
                            <span>
                                <CalendarOutlined /> {when.weekday}, {when.day} {when.month} {when.year} · {when.time}
                            </span>
                        )}
                        {match.venueName && (
                            <span>
                                <EnvironmentOutlined /> {match.venueName}
                            </span>
                        )}
                    </span>
                </div>
                {isAdmin && (
                    <div className="mx-board__manage">
                        <MatchLivePanel fixture={match} onSuccess={onRefresh} isSuperAdmin={isSuperAdmin} compact />
                    </div>
                )}
            </div>

            <div className="mx-board__main">
                {team("home")}
                <div className="mx-score">{centre}</div>
                {team("away")}
            </div>

            {(homeScorers.length > 0 || awayScorers.length > 0) && (
                <div className="mx-board__scorers">
                    <ScorerList scorers={homeScorers} side="home" />
                    <span className="mx-scorers__ball">
                        <MatchEventIcon type="GOAL" size={13} title="Goals" />
                    </span>
                    <ScorerList scorers={awayScorers} side="away" />
                </div>
            )}
        </section>
    );
}
