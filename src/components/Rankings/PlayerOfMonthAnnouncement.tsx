import React from "react";
import { ConfigProvider } from "antd";
import { ArrowRightOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { useGetLatestAwardQuery, useGetRankingsQuery } from "../../state/features/points/pointsSlice";
import usePlayerPhotos from "../../hooks/usePlayerPhotos";
import { selectLoginInfo } from "../../state/slices/loginInfoSlice";
import { PANEL_THEME } from "../../theme/panelTheme";
import PodiumChase from "./PodiumChase";
import PotmHero, { heroPodium } from "./PotmHero";
import { clubDayOfMonth, currentClubMonth, shiftMonth } from "./pointsUtils";
import "./Rankings.css";

/** How long into a month last month's winners stay on the dashboard before the new race takes over. */
const WINNERS_SHOWN_DAYS = 7;

/**
 * Player of the Month on the dashboard. For the first week of a month it announces last month's
 * winners; after that, and whenever they are not out yet, it shows the race for this month so far.
 */
export default function PlayerOfMonthAnnouncement({ style }: { style?: React.CSSProperties }) {
    const navigate = useNavigate();
    const photos = usePlayerPhotos();
    const meId = Number(useSelector(selectLoginInfo).userId) || undefined;
    const month = currentClubMonth();
    const { data: latest } = useGetLatestAwardQuery();
    const { data: race } = useGetRankingsQuery({ month });

    const winners = latest && latest.month === shiftMonth(month, -1) && clubDayOfMonth() <= WINNERS_SHOWN_DAYS ? latest : null;
    const raceOn = (race?.rows.length ?? 0) > 0;
    let podium;
    // Everyone in the month shown, in order: the chasers beside the podium come from here.
    let rows = race?.rows ?? [];
    if (winners) {
        podium = heroPodium(winners.month, winners, undefined, winners.matchesCounted, false);
        rows = winners.rankings;
    } else if (raceOn) {
        podium = heroPodium(month, null, race?.rows, race?.matchesCounted ?? 0, true);
    } else if (latest) {
        podium = heroPodium(latest.month, latest, undefined, latest.matchesCounted, false);
        rows = latest.rankings;
    }
    if (!podium) return null;
    const shown = podium.month;
    const rankingsLink = shown === month ? "/rankings?board=month" : `/rankings?period=${shown}&board=month`;

    return (
        <ConfigProvider theme={PANEL_THEME}>
            <div style={style}>
                <PotmHero
                    podium={podium}
                    photos={photos}
                    onPlayer={(id) => navigate(`/rankings/players/${id}?month=${shown}`)}
                    ribbon
                    asideWideOnly
                    compact
                    aside={
                        <PodiumChase
                            podium={podium}
                            rows={rows}
                            photos={photos}
                            meId={meId}
                            onPlayer={(id) => navigate(`/rankings/players/${id}?month=${shown}`)}
                            onFullRanking={() => navigate(rankingsLink)}
                        />
                    }
                    footer={
                        <button
                            type="button"
                            className="rk-link"
                            onClick={() => navigate(shown === month ? "/rankings" : `/rankings?period=${shown}`)}
                        >
                            Full rankings <ArrowRightOutlined />
                        </button>
                    }
                />
            </div>
        </ConfigProvider>
    );
}
