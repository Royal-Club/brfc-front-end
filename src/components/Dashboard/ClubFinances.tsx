import { Col, Row, Skeleton } from "antd";
import {
  DollarOutlined,
  MinusCircleOutlined,
  WalletOutlined,
  TeamOutlined,
} from "@ant-design/icons";
import React, { useState } from "react";
import { useGetAccountSummaryQuery } from "../../state/features/account/accountSummarySlice";
import styles from "./ClubFinances.module.css";
import PlayerCollectionMetrics from "./PlayerCollectionMetricsTable";
import AnalyticsCard from "./AnalyticsCard";
import { SectionHeader } from "../CommonAtoms/ClubUI";

interface ClubFinancesProps {
  isDarkMode?: boolean;
}

const pct = (part: number, whole: number) =>
  whole > 0 ? Math.max(0, Math.min(100, Math.round((part / whole) * 100))) : 0;

/**
 * The club's money at a glance: what has come in, what has gone out, what is left, and each
 * player's contributions. It was the dashboard until the rankings overview took that place.
 */
const ClubFinances: React.FC<ClubFinancesProps> = ({ isDarkMode = false }) => {
  const [selectedYear, setSelectedYear] = useState<number>();

  // Queries
  const { data: accountSummaryData, isLoading: isSummaryLoading } =
    useGetAccountSummaryQuery();

  const totalCollection = accountSummaryData?.content?.totalCollection || 0;
  const totalExpense = accountSummaryData?.content?.totalExpense || 0;
  const currentBalance = accountSummaryData?.content?.currentBalance || 0;
  const spentPct = pct(totalExpense, totalCollection);
  const retainedPct = pct(currentBalance, totalCollection);

  return (
    <div className={styles.financesPage}>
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

export default ClubFinances;
