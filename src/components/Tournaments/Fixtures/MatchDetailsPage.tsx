import React from "react";
import { ConfigProvider, Spin } from "antd";
import { ApartmentOutlined, ControlOutlined, UnorderedListOutlined } from "@ant-design/icons";
import { useParams, useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { useGetMatchEventsQuery, useGetMatchQuery } from "../../../state/features/fixtures/fixturesSlice";
import { IFixture } from "../../../state/features/fixtures/fixtureTypes";
import { useGetTournamentSummaryQuery } from "../../../state/features/tournaments/tournamentsSlice";
import { selectLoginInfo } from "../../../state/slices/loginInfoSlice";
import { canConductMatches, isSuperAdmin } from "../../../utils/roleUtils";
import useMatchClock from "../../../hooks/useMatchClock";
import { PANEL_THEME } from "../../../theme/panelTheme";
import MatchEventTimeline from "./MatchEventTimeline";
import QuickEventRecorder from "./QuickEventRecorder";
import MatchScoreboard, { statusInfo } from "./MatchScoreboard";
import MatchLivePanel from "./MatchLivePanel";
import MatchFormationsPanel from "../Formation/MatchFormationsPanel";
import MotmPanel from "./MotmPanel";
import MatchStatsPanel from "./MatchStatsPanel";
import "./MatchDetailsPage.css";

type MatchTab = "events" | "lineups" | "control";

/** The match's state and clock beside the buttons that move it on. */
function MatchStateBar({ match, onRefresh, superAdmin }: { match: IFixture; onRefresh: () => void; superAdmin: boolean }) {
  const clock = useMatchClock(match);
  const status = statusInfo(match.matchStatus);
  const clockShown = match.matchStatus !== "SCHEDULED" && match.matchStatus !== "CANCELLED";
  return (
    <section className="mx-panel mx-state" aria-label="Match state">
      <div className="mx-state__now">
        <span className={`mx-pill mx-pill--${status.tone}`}>{status.label}</span>
        {clockShown && <span className="mx-state__clock">{clock}</span>}
        {match.matchDurationMinutes ? <span className="mx-state__len">of {match.matchDurationMinutes} min</span> : null}
      </div>
      <MatchLivePanel fixture={match} onSuccess={onRefresh} isSuperAdmin={superAdmin} buttons />
    </section>
  );
}

export default function MatchDetailsPage() {
  const { matchId } = useParams<{ matchId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const loginInfo = useSelector(selectLoginInfo);
  const canConduct = canConductMatches(loginInfo.roles);
  const superAdmin = isSuperAdmin(loginInfo.roles || []);

  const { data: matchResponse, isLoading, refetch } = useGetMatchQuery(
    { matchId: Number(matchId) },
    { skip: !matchId }
  );

  const match = matchResponse?.content;

  const { data: eventsData } = useGetMatchEventsQuery({ matchId: Number(matchId) }, { skip: !matchId });

  const { data: tournamentSummary } = useGetTournamentSummaryQuery(
    { tournamentId: match?.tournamentId || 0 },
    { skip: !match?.tournamentId }
  );

  const handleRefresh = () => {
    refetch();
  };

  if (isLoading || !match) {
    return (
      <div style={{ padding: 24, textAlign: "center" }}>
        <Spin size="large" />
      </div>
    );
  }

  // Build team players map
  const teamPlayersMap: Record<number, Array<{ id: number; name: string }>> = {};
  const tournament = tournamentSummary?.content?.[0];
  if (tournament?.teams) {
    tournament.teams.forEach((team) => {
      teamPlayersMap[team.teamId] = (team.players || []).map((player) => ({
        id: player.playerId,
        name: player.playerName,
      }));
    });
  }

  const events = eventsData?.content || [];
  const eventCount = events.filter(
    (event) => event.eventType !== "MATCH_STARTED" && event.eventType !== "MATCH_COMPLETED"
  ).length;
  const live = match.matchStatus === "ONGOING";
  // Man of the Match once the match has kicked off: a live race, then the decision.
  const showMotm = ["ONGOING", "PAUSED", "COMPLETED"].includes(String(match.matchStatus));
  const eventsKey = [
    match.matchStatus,
    ...events.map(
      (event) => `${event.id}:${event.eventType}:${event.playerId ?? ""}:${event.relatedPlayerId ?? ""}:${event.teamId ?? ""}`
    ),
  ].join("|");

  // Live control is for whoever runs matches; everyone else sees the match and its line-ups.
  const tabs: Array<{ key: MatchTab; label: string; short: string; icon: React.ReactNode; count?: number; dot?: boolean }> = [
    { key: "events", label: "Events", short: "Events", icon: <UnorderedListOutlined />, count: eventCount || undefined },
    { key: "lineups", label: "Line-ups", short: "Line-ups", icon: <ApartmentOutlined /> },
    ...(canConduct
      ? [{ key: "control" as MatchTab, label: "Live control", short: "Control", icon: <ControlOutlined />, dot: live }]
      : []),
  ];
  const asked = searchParams.get("tab") as MatchTab | null;
  const activeTab: MatchTab = tabs.some((tab) => tab.key === asked) ? (asked as MatchTab) : "events";

  const openTab = (key: MatchTab) => {
    const next = new URLSearchParams(searchParams);
    if (key === "events") next.delete("tab");
    else next.set("tab", key);
    setSearchParams(next, { replace: true });
    // The score and clock may have moved on while another tab was open.
    handleRefresh();
  };

  const timelineProps = {
    matchId: match.id,
    homeTeamId: match.homeTeamId,
    awayTeamId: match.awayTeamId,
    homeTeamName: match.homeTeamName,
    awayTeamName: match.awayTeamName,
    matchDurationMinutes: match.matchDurationMinutes,
    elapsedTimeSeconds: match.elapsedTimeSeconds,
    startedAt: match.startedAt,
    completedAt: match.completedAt,
    matchStatus: match.matchStatus,
    homeTeamPlayers: teamPlayersMap[match.homeTeamId] || [],
    awayTeamPlayers: teamPlayersMap[match.awayTeamId] || [],
  };

  // Navy panels in either app theme, so the controls inside them take the dark palette. The
  // scoreboard and the tabs make one header card.
  return (
    <ConfigProvider theme={PANEL_THEME}>
      <div className="mx-page">
        <div className="mx-head">
          <MatchScoreboard
            match={match}
            isAdmin={canConduct}
            isSuperAdmin={superAdmin}
            onRefresh={handleRefresh}
          />

          <div className="mx-tabs" role="tablist" aria-label="Match">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                id={`mx-tab-${tab.key}`}
                aria-selected={activeTab === tab.key}
                aria-controls={`mx-view-${tab.key}`}
                className={`mx-tab${activeTab === tab.key ? " is-on" : ""}`}
                onClick={() => openTab(tab.key)}
              >
                {tab.icon}
                <span className="mx-tab__label">{tab.label}</span>
                <span className="mx-tab__short">{tab.short}</span>
                {tab.count !== undefined && <span className="mx-tab__count">{tab.count}</span>}
                {tab.dot && <span className="mx-tab__live" aria-label="Live" />}
              </button>
            ))}
          </div>
        </div>

        <div className="mx-view" role="tabpanel" id={`mx-view-${activeTab}`} aria-labelledby={`mx-tab-${activeTab}`}>
          {/* Once the match is under way: the sides compared over the timeline, Man of the Match beside them. */}
          {activeTab === "events" &&
            (showMotm ? (
              <div className={`mx-eventsview${match.matchStatus === "COMPLETED" ? " mx-eventsview--done" : ""}`}>
                <div className="mx-eventsview__main">
                  <MatchStatsPanel
                    events={events}
                    homeTeamId={match.homeTeamId}
                    awayTeamId={match.awayTeamId}
                    homeTeamName={match.homeTeamName}
                    awayTeamName={match.awayTeamName}
                  />
                  <MatchEventTimeline {...timelineProps} />
                </div>
                <MotmPanel matchId={match.id} eventsKey={eventsKey} canConduct={canConduct} />
              </div>
            ) : (
              <MatchEventTimeline {...timelineProps} />
            ))}

          {/* Read-only unless you captain one of the teams or run the tournament. */}
          {activeTab === "lineups" && (
            <MatchFormationsPanel
              matchId={match.id}
              homeTeamId={match.homeTeamId}
            />
          )}

          {activeTab === "control" && canConduct && (
            <div className="mx-control">
              <div className="mx-control__main">
                <MatchStateBar match={match} onRefresh={handleRefresh} superAdmin={superAdmin} />
                <QuickEventRecorder
                  matchId={match.id}
                  fixture={match}
                  homeTeamPlayers={teamPlayersMap[match.homeTeamId] || []}
                  awayTeamPlayers={teamPlayersMap[match.awayTeamId] || []}
                  onSuccess={handleRefresh}
                  canEditCompleted={superAdmin}
                />
              </div>
              <MatchEventTimeline
                {...timelineProps}
                title="Latest events"
                limit={6}
                onShowAll={() => openTab("events")}
              />
            </div>
          )}
        </div>
      </div>
    </ConfigProvider>
  );
}
