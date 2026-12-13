import React from "react";
import { useGetLatestTournamentWithUserStatusQuery } from "../../state/features/tournaments/tournamentsSlice";
import LatestTournamentCard from "../Dashboard/LatestTournamentCard";

/**
 * The next match day at the top of the dashboard: when and where, who is in, and the member's own
 * answer. It is what most members open the app to check, so it leads the page. With no match on or
 * coming up, it goes. The card asks for the same match, so this adds no request.
 */
export default function NextMatchday() {
    const { data, isLoading } = useGetLatestTournamentWithUserStatusQuery();
    if (!isLoading && !data?.content) return null;

    return (
        <section className="rk-next" aria-label="Next matchday">
            <LatestTournamentCard />
        </section>
    );
}
