import React, { useState } from "react";
import {
  Card,
  Row,
  Col,
  Button,
  Space,
  Tag,
  message,
  Dropdown,
  Menu,
  theme,
} from "antd";
import {
  PlayCircleOutlined,
  PauseCircleOutlined,
  CheckCircleOutlined,
  EditOutlined,
  SettingOutlined,
} from "@ant-design/icons";
import {
  useStartMatchMutation,
  usePauseMatchMutation,
  useResumeMatchMutation,
  useCompleteMatchMutation,
  useUpdatePenaltyShootoutMutation,
} from "../../../state/features/fixtures/fixturesSlice";
import { IFixture } from "../../../state/features/fixtures/fixtureTypes";
import { getStatusColor } from "../../../utils/matchStatusUtils";
import { canHavePenaltyShootout } from "../../../utils/matchResult";
import StartMatchModal from "./StartMatchModal";
import CompleteMatchModal, { PenaltyShootoutScores } from "./CompleteMatchModal";

interface MatchLivePanelProps {
  fixture: IFixture;
  onSuccess?: () => void;
  compact?: boolean;
  /** May enter or correct a completed match's penalty shootout. */
  isSuperAdmin?: boolean;
}

export default function MatchLivePanel({
  fixture,
  onSuccess,
  compact = false,
  isSuperAdmin = false,
}: MatchLivePanelProps) {
  const [startMatch, { isLoading: startLoading }] = useStartMatchMutation();
  const [pauseMatch] = usePauseMatchMutation();
  const [resumeMatch] = useResumeMatchMutation();
  const [completeMatch, { isLoading: completeLoading }] =
    useCompleteMatchMutation();
  const [updatePenaltyShootout, { isLoading: penaltiesLoading }] =
    useUpdatePenaltyShootoutMutation();
  const [menuVisible, setMenuVisible] = useState(false);
  const [startModalVisible, setStartModalVisible] = useState(false);
  const [completeModalVisible, setCompleteModalVisible] = useState(false);
  const [penaltiesModalVisible, setPenaltiesModalVisible] = useState(false);
  const { token } = theme.useToken();

  const handleStartMatch = () => {
    setMenuVisible(false);
    setStartModalVisible(true);
  };

  const handleStartConfirm = async (venueId?: number, matchDurationMinutes?: number) => {
    try {
      await startMatch({ 
        matchId: fixture.id,
        venueId,
        matchDurationMinutes,
      }).unwrap();

      message.success("Match started successfully");
      setStartModalVisible(false);
      onSuccess?.();
    } catch (error: any) {
      message.error(error?.data?.message || "Failed to start match");
    }
  };

  const handleCompleteMatch = () => {
    setMenuVisible(false);
    setCompleteModalVisible(true);
  };

  const handlePauseResume = async () => {
    setMenuVisible(false);
    const pausing = fixture.matchStatus === "ONGOING";
    try {
      if (pausing) {
        await pauseMatch({ matchId: fixture.id }).unwrap();
      } else {
        await resumeMatch({ matchId: fixture.id }).unwrap();
      }
      message.success(pausing ? "Match paused" : "Match resumed");
      onSuccess?.();
    } catch (error: any) {
      message.error(error?.data?.message || (pausing ? "Failed to pause match" : "Failed to resume match"));
    }
  };

  const handleCompleteConfirm = async (shootout: PenaltyShootoutScores) => {
    try {
      // The server stops the clock and takes the score from the recorded goals.
      await completeMatch({
        matchId: fixture.id,
        homePenaltyScore: shootout.homePenaltyScore ?? undefined,
        awayPenaltyScore: shootout.awayPenaltyScore ?? undefined,
      }).unwrap();

      message.success("Match completed successfully");
      setCompleteModalVisible(false);
      onSuccess?.();
    } catch (error: any) {
      message.error(error?.data?.message || "Failed to complete match");
    }
  };

  const handleEditPenalties = () => {
    setMenuVisible(false);
    setPenaltiesModalVisible(true);
  };

  const handlePenaltiesConfirm = async (shootout: PenaltyShootoutScores) => {
    try {
      await updatePenaltyShootout({ matchId: fixture.id, ...shootout }).unwrap();
      message.success(
        shootout.homePenaltyScore == null ? "Penalty shootout removed" : "Penalty shootout saved"
      );
      setPenaltiesModalVisible(false);
      onSuccess?.();
    } catch (error: any) {
      message.error(error?.data?.message || "Failed to save the penalty shootout");
    }
  };

  const inProgress = fixture.matchStatus === "ONGOING" || fixture.matchStatus === "PAUSED";
  const canEditPenalties =
    fixture.matchStatus === "COMPLETED" && isSuperAdmin && canHavePenaltyShootout(fixture);

  const matchControlMenu = (
    <Menu>
      {fixture.matchStatus === "SCHEDULED" && (
        <Menu.Item
          key="start"
          icon={<PlayCircleOutlined />}
          onClick={handleStartMatch}
        >
          Start Match
        </Menu.Item>
      )}
      {inProgress && (
        <Menu.Item
          key="pause-resume"
          icon={fixture.matchStatus === "ONGOING" ? <PauseCircleOutlined /> : <PlayCircleOutlined />}
          onClick={handlePauseResume}
        >
          {fixture.matchStatus === "ONGOING" ? "Pause Match" : "Resume Match"}
        </Menu.Item>
      )}
      {inProgress && (
        <Menu.Item
          key="complete"
          icon={<CheckCircleOutlined />}
          onClick={handleCompleteMatch}
          danger
        >
          Complete Match
        </Menu.Item>
      )}
      {canEditPenalties && (
        <Menu.Item
          key="penalties"
          icon={<EditOutlined />}
          onClick={handleEditPenalties}
        >
          Edit Penalty Shootout
        </Menu.Item>
      )}
      {fixture.matchStatus === "COMPLETED" && !canEditPenalties && (
        <Menu.Item key="info" disabled>
          Match is already completed
        </Menu.Item>
      )}
      {fixture.matchStatus === "CANCELLED" && (
        <Menu.Item key="cancelled" disabled>
          Match was cancelled
        </Menu.Item>
      )}
    </Menu>
  );

  // Compact mode - just the button with status tag
  if (compact) {
    return (
      <>
        <Dropdown
          overlay={matchControlMenu}
          trigger={["click"]}
          open={menuVisible}
          onOpenChange={setMenuVisible}
        >
          <Button
            icon={<SettingOutlined />}
            size="large"
            style={{
              borderRadius: 12,
              height: 48,
              paddingLeft: 20,
              paddingRight: 20,
              background: token.colorBgContainer,
              backdropFilter: "blur(10px)",
              border: `2px solid ${token.colorBorder}`,
              boxShadow: token.colorBgContainer === '#ffffff'
                ? "0 4px 12px rgba(0,0,0,0.15)"
                : "0 4px 12px rgba(0,0,0,0.4)",
              fontWeight: 600,
              display: "flex",
              alignItems: "center",
              gap: 8,
              color: token.colorText,
            }}
          >
            <Tag
              color={getStatusColor(fixture.matchStatus)}
              style={{
                fontSize: 12,
                padding: "4px 12px",
                fontWeight: 700,
                margin: 0,
                border: "none",
              }}
            >
              {fixture.matchStatus}
            </Tag>
            Match Settings
          </Button>
        </Dropdown>

        {/* Start Match Modal */}
        <StartMatchModal
          open={startModalVisible}
          fixture={fixture}
          onCancel={() => setStartModalVisible(false)}
          onConfirm={handleStartConfirm}
          isLoading={startLoading}
        />

        {/* Complete Match Modal */}
        <CompleteMatchModal
          open={completeModalVisible}
          fixture={fixture}
          onCancel={() => setCompleteModalVisible(false)}
          onConfirm={handleCompleteConfirm}
          isLoading={completeLoading}
        />

        {/* Penalty Shootout Modal (SUPERADMIN, completed knockout match) */}
        <CompleteMatchModal
          open={penaltiesModalVisible}
          fixture={fixture}
          mode="penalties"
          onCancel={() => setPenaltiesModalVisible(false)}
          onConfirm={handlePenaltiesConfirm}
          isLoading={penaltiesLoading}
        />
      </>
    );
  }

  // Full card mode
  return (
    <>
      <Card
        title="Match Controls"
        extra={
          <Dropdown
            overlay={matchControlMenu}
            trigger={["click"]}
            visible={menuVisible}
            onVisibleChange={setMenuVisible}
          >
            <Button
              icon={<SettingOutlined />}
              size="large"
              style={{ borderRadius: 8 }}
            >
              Match Settings
            </Button>
          </Dropdown>
        }
        style={{
          borderRadius: 12,
          border: "none",
          boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
        }}
      >
        <Row gutter={[16, 16]} align="middle">
          <Col xs={24}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <span style={{ fontSize: 14, fontWeight: 600, color: "#666" }}>
                Current Status:
              </span>
              <Tag
                color={getStatusColor(fixture.matchStatus)}
                style={{ fontSize: 14, padding: "6px 16px", fontWeight: 600 }}
              >
                {fixture.matchStatus}
              </Tag>
            </div>
          </Col>
        </Row>
      </Card>

      {/* Start Match Modal */}
      <StartMatchModal
        open={startModalVisible}
        fixture={fixture}
        onCancel={() => setStartModalVisible(false)}
        onConfirm={handleStartConfirm}
        isLoading={startLoading}
      />

      {/* Complete Match Modal */}
      <CompleteMatchModal
        open={completeModalVisible}
        fixture={fixture}
        onCancel={() => setCompleteModalVisible(false)}
        onConfirm={handleCompleteConfirm}
        isLoading={completeLoading}
      />

      {/* Penalty Shootout Modal (SUPERADMIN, completed knockout match) */}
      <CompleteMatchModal
        open={penaltiesModalVisible}
        fixture={fixture}
        mode="penalties"
        onCancel={() => setPenaltiesModalVisible(false)}
        onConfirm={handlePenaltiesConfirm}
        isLoading={penaltiesLoading}
      />
    </>
  );
}
