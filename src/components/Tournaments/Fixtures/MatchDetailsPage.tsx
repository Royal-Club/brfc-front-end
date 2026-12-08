import React, { useState } from "react";
import {
  Spin,
  Tabs,
  Badge,
  Alert,
  theme,
} from "antd";
import {
  LockOutlined,
} from "@ant-design/icons";
import { useParams, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import { useGetMatchQuery } from "../../../state/features/fixtures/fixturesSlice";
import { useGetTournamentSummaryQuery } from "../../../state/features/tournaments/tournamentsSlice";
import { selectLoginInfo } from "../../../state/slices/loginInfoSlice";
import { canConductMatches, isSuperAdmin } from "../../../utils/roleUtils";
import MatchEventTimeline from "./MatchEventTimeline";
import QuickEventRecorder from "./QuickEventRecorder";
import ElectricTeamBanner from "./ElectricTeamBanner";
import MatchFormationsPanel from "../Formation/MatchFormationsPanel";
const { useToken } = theme;

export default function MatchDetailsPage() {
  const { matchId } = useParams<{ matchId: string }>();
  const navigate = useNavigate();
  const [refetchKey, setRefetchKey] = useState(0);
  const loginInfo = useSelector(selectLoginInfo);
  const canConduct = canConductMatches(loginInfo.roles);
  const superAdmin = isSuperAdmin(loginInfo.roles || []);
  const { token } = useToken();

  const { data: matchResponse, isLoading, refetch } = useGetMatchQuery(
    { matchId: Number(matchId) },
    { skip: !matchId }
  );

  const match = matchResponse?.content;

  const { data: tournamentSummary } = useGetTournamentSummaryQuery(
    { tournamentId: match?.tournamentId || 0 },
    { skip: !match?.tournamentId }
  );

  const handleRefresh = () => {
    refetch();
    setRefetchKey((prev) => prev + 1);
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

  return (
    <div style={{ padding: "16px", maxWidth: "1400px", margin: "0 auto" }}>
      {/* Electric Team Banner */}
      <ElectricTeamBanner
        match={match}
        colorBgContainer={token.colorBgContainer}
        isAdmin={canConduct}
        isSuperAdmin={superAdmin}
        onRefresh={handleRefresh}
      />

      {/* Tabs Section */}
      <div style={{ marginTop: "16px" }}>
        <Tabs
          defaultActiveKey="information"
          onChange={handleRefresh}
          size="large"
          items={[
            // First Tab: Recent Events Timeline
            {
              key: "information",
              label: "Recent Events",
              children: (
                <MatchEventTimeline
                  matchId={match.id}
                  homeTeamId={match.homeTeamId}
                  awayTeamId={match.awayTeamId}
                  matchDurationMinutes={match.matchDurationMinutes}
                  elapsedTimeSeconds={match.elapsedTimeSeconds}
                  startedAt={match.startedAt}
                  completedAt={match.completedAt}
                  matchStatus={match.matchStatus}
                />
              ),
            },

            // Second Tab: Line-ups — read-only unless you captain one of the teams
            {
              key: "formations",
              label: "Line-ups",
              children: <MatchFormationsPanel matchId={match.id} />,
            },

            // Third Tab: Live Control & Events (Admin/Coordinator Only)
            ...(canConduct
              ? [
                  {
                    key: "live",
                    label: (
                      <span>
                        <Badge dot={match.matchStatus === "ONGOING"} color="red">
                          Live Control & Record Events
                        </Badge>
                      </span>
                    ),
                    children: (
                      <QuickEventRecorder
                        matchId={match.id}
                        fixture={match}
                        homeTeamPlayers={teamPlayersMap[match.homeTeamId] || []}
                        awayTeamPlayers={teamPlayersMap[match.awayTeamId] || []}
                        onSuccess={handleRefresh}
                        canEditCompleted={superAdmin}
                      />
                    ),
                  },
                ]
              : [
                  {
                    key: "live",
                    label: (
                      <span style={{ display: "flex", alignItems: "center", gap: 8, opacity: 0.5 }}>
                        <LockOutlined style={{ fontSize: 12 }} />
                        Live Control & Events
                      </span>
                    ),
                    disabled: true,
                    children: (
                      <Alert
                        message="Access Required"
                        description="Only administrators and coordinators can access live match controls and event recording."
                        type="warning"
                        showIcon
                      />
                    ),
                  },
                ]),
          ]}
        />
      </div>
    </div>
  );
}
