import React from "react";
import { IMatchEvent } from "../../../state/features/fixtures/fixtureTypes";
import { teamInitials } from "./MatchScoreboard";
import { teamStatsOf } from "./teamStats";

interface MatchStatsPanelProps {
    events: IMatchEvent[];
    homeTeamId: number;
    awayTeamId: number;
    homeTeamName: string;
    awayTeamName: string;
}

/**
 * The two sides compared, line by line: each side's number either end of a bar split between them.
 * A row of cells in a wide panel; one line each in a narrow one.
 */
export default function MatchStatsPanel({ events, homeTeamId, awayTeamId, homeTeamName, awayTeamName }: MatchStatsPanelProps) {
    const stats = teamStatsOf(events, homeTeamId, awayTeamId);

    return (
        <section className="mx-panel mx-stats" aria-label="Match stats">
            <div className="mx-panel__head">
                <h3 className="mx-panel__title">Match stats</h3>
                <ul className="mx-stats__teams" aria-hidden="true">
                    <li className="mx-stats__team mx-stats__team--home">
                        <i className="mx-crest mx-crest--xs">{teamInitials(homeTeamName)}</i>
                        {homeTeamName}
                    </li>
                    <li className="mx-stats__team mx-stats__team--away">
                        <i className="mx-crest mx-crest--xs">{teamInitials(awayTeamName)}</i>
                        {awayTeamName}
                    </li>
                </ul>
            </div>
            <ul className="mx-stats__grid">
                {stats.map((stat) => (
                    <li key={stat.key} className="mx-stat">
                        <span className="mx-sr">
                            {stat.label}: {homeTeamName} {stat.home}, {awayTeamName} {stat.away}
                        </span>
                        <span className="mx-stat__label" aria-hidden="true">
                            {stat.label}
                        </span>
                        <b className={`mx-stat__n mx-stat__n--home${stat.home > stat.away ? " is-ahead" : ""}`} aria-hidden="true">
                            {stat.home}
                        </b>
                        <span className="mx-stat__bar" aria-hidden="true">
                            {stat.home > 0 && <span className="mx-stat__fill mx-stat__fill--home" style={{ flexGrow: stat.home }} />}
                            {stat.away > 0 && <span className="mx-stat__fill mx-stat__fill--away" style={{ flexGrow: stat.away }} />}
                        </span>
                        <b className={`mx-stat__n mx-stat__n--away${stat.away > stat.home ? " is-ahead" : ""}`} aria-hidden="true">
                            {stat.away}
                        </b>
                    </li>
                ))}
            </ul>
        </section>
    );
}
