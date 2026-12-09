import { Col, Row, Skeleton } from "antd";
import {
  DollarOutlined,
  MinusCircleOutlined,
  WalletOutlined,
  TrophyOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import React, { useState } from "react";
import { useGetAccountSummaryQuery } from "../../state/features/account/accountSummarySlice";
import { useGetLatestTournamentWithUserStatusQuery } from "../../state/features/tournaments/tournamentsSlice";
import styles from "./DashboardComponent.module.css";

// Import components
import PlayerCollectionMetrics from "./PlayerCollectionMetricsTable";
import LatestTournamentCard from "./LatestTournamentCard";
import AnalyticsCard from "./AnalyticsCard";
import { SectionHeader } from "../CommonAtoms/ClubUI";
import PlayerOfMonthAnnouncement from "../Rankings/PlayerOfMonthAnnouncement";

interface DashboardProps {
  isDarkMode?: boolean;
}

const pct = (part: number, whole: number) =>
  whole > 0 ? Math.max(0, Math.min(100, Math.round((part / whole) * 100))) : 0;

const Dashboard: React.FC<DashboardProps> = ({ isDarkMode = false }) => {
  const [selectedYear, setSelectedYear] = useState<number>();

  // Queries
  const { data: accountSummaryData, isLoading: isSummaryLoading } =
    useGetAccountSummaryQuery();
  // The same request the matchday card makes, so this adds no call. The server answers with the
  // match that is on or coming up, or nothing at all once there is none.
  const { data: nextMatchday, isLoading: isMatchdayLoading } =
    useGetLatestTournamentWithUserStatusQuery();
  const showMatchday = isMatchdayLoading || Boolean(nextMatchday?.content);

  const totalCollection = accountSummaryData?.content?.totalCollection || 0;
  const totalExpense = accountSummaryData?.content?.totalExpense || 0;
  const currentBalance = accountSummaryData?.content?.currentBalance || 0;
  const spentPct = pct(totalExpense, totalCollection);
  const retainedPct = pct(currentBalance, totalCollection);

  return (
    <div className={styles.dashboardContainer}>
      {/* Next matchday first: it is what most members open the app to answer. With no match
          coming up the section goes, and the finances lead the page. */}
      {showMatchday && (
        <div style={{ marginBottom: 24 }}>
          <SectionHeader icon={<TrophyOutlined />} label="Next Matchday" />
          <LatestTournamentCard />
        </div>
      )}

      {/* Last month's Player of the Month, through the month after it. */}
      <PlayerOfMonthAnnouncement style={{ marginBottom: 24 }} />

      {/* Account Summary Section */}
      <div style={{ marginBottom: 28 }}>
        <SectionHeader icon={<WalletOutlined />} label="Club Finances" />
        {isSummaryLoading ? (
          <Row gutter={[16, 16]}>
            {[0, 1, 2].map((i) => (
              <Col key={i} xs={24} lg={8}>
                <div className="club-kpi" style={{ padding: '14px 18px' }}>
                  <Skeleton active avatar={{ shape: "square" }} title={false} paragraph={{ rows: 2 }} />
                </div>
              </Col>
            ))}
          </Row>
        ) : (
          // Three across only where each card has room for a seven-figure taka amount.
          <Row gutter={[16, 16]}>
            <Col xs={24} lg={8}>
              <AnalyticsCard
                compact
                title="Total Collections"
                value={totalCollection}
                accentColor="#43C46F"
                icon={<DollarOutlined />}
                to="/ac/reports/contributions"
                ctaLabel="Open the contribution report"
                footer={{ label: "Money in", caption: "Everything received to date" }}
              />
            </Col>
            <Col xs={24} lg={8}>
              <AnalyticsCard
                compact
                title="Total Expenses"
                value={totalExpense}
                accentColor="#FF6B6B"
                icon={<MinusCircleOutlined />}
                to="/ac/reports/bill-payments"
                ctaLabel="Open the bill payment report"
                footer={{ label: "spent", percent: spentPct }}
              />
            </Col>
            <Col xs={24} lg={8}>
              <AnalyticsCard
                compact
                title="Account Balance"
                value={currentBalance}
                accentColor="#C6A15B"
                icon={<WalletOutlined />}
                to="/ac/reports/financial-health"
                ctaLabel="Open financial health"
                footer={{ label: "in reserve", percent: retainedPct }}
              />
            </Col>
          </Row>
        )}
      </div>

      {/* Player Contributions Section */}
      <div style={{ marginBottom: 12 }}>
        <SectionHeader icon={<TeamOutlined />} label="Player Contributions" />
        <PlayerCollectionMetrics
          selectedYear={selectedYear}
          onYearChange={setSelectedYear}
          isDarkMode={isDarkMode}
        />
      </div>
    </div>
  );
};

export default Dashboard;
