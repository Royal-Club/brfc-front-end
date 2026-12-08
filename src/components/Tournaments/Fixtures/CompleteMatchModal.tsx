import React, { useEffect, useState } from "react";
import {
  Checkbox,
  InputNumber,
  Modal,
  Space,
  Typography,
  theme,
} from "antd";
import { CheckCircleOutlined, EditOutlined } from "@ant-design/icons";
import { IFixture } from "../../../state/features/fixtures/fixtureTypes";
import { formatMatchTime } from "../../../utils/matchTimeUtils";
import { canHavePenaltyShootout, hasPenaltyShootout } from "../../../utils/matchResult";
import moment from "moment";

const { Text } = Typography;

/** Both scores, or both null for no shootout. */
export interface PenaltyShootoutScores {
  homePenaltyScore: number | null;
  awayPenaltyScore: number | null;
}

interface CompleteMatchModalProps {
  open: boolean;
  fixture: IFixture;
  /**
   * complete: end a match in progress, with a shootout if a level knockout match went to one.
   * penalties: enter, correct or remove the shootout of a completed match.
   */
  mode?: "complete" | "penalties";
  onCancel: () => void;
  onConfirm: (shootout: PenaltyShootoutScores) => Promise<void>;
  isLoading?: boolean;
}

const NO_SHOOTOUT: PenaltyShootoutScores = { homePenaltyScore: null, awayPenaltyScore: null };

export default function CompleteMatchModal({
  open,
  fixture,
  mode = "complete",
  onCancel,
  onConfirm,
  isLoading = false,
}: CompleteMatchModalProps) {
  const { token } = theme.useToken();
  const editingPenalties = mode === "penalties";
  const shootoutAllowed = canHavePenaltyShootout(fixture);

  const [decidedOnPenalties, setDecidedOnPenalties] = useState(false);
  const [homePens, setHomePens] = useState<number | null>(null);
  const [awayPens, setAwayPens] = useState<number | null>(null);

  // Start from what is on record each time the modal opens; a refetch while it is open keeps
  // what has been typed.
  useEffect(() => {
    if (!open) return;
    const onRecord = hasPenaltyShootout(fixture);
    setDecidedOnPenalties(onRecord);
    setHomePens(onRecord ? fixture.homePenaltyScore ?? null : null);
    setAwayPens(onRecord ? fixture.awayPenaltyScore ?? null : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const shootoutError = (() => {
    if (!shootoutAllowed || !decidedOnPenalties) return null;
    if (homePens == null || awayPens == null) return "Enter both teams' penalty scores.";
    if (homePens === awayPens) return "A penalty shootout cannot end level.";
    return null;
  })();

  const handleOk = async () => {
    if (shootoutError) return;
    try {
      await onConfirm(
        shootoutAllowed && decidedOnPenalties
          ? { homePenaltyScore: homePens, awayPenaltyScore: awayPens }
          : NO_SHOOTOUT
      );
    } catch (error) {
      console.error("Failed to save match result:", error);
    }
  };

  const startedAt = fixture.startedAt
    ? moment.utc(fixture.startedAt).local().format("YYYY-MM-DD HH:mm:ss")
    : null;
  const played = formatMatchTime(fixture);

  return (
    <Modal
      title={
        <Space size="middle">
          {editingPenalties ? (
            <EditOutlined style={{ fontSize: 20, color: token.colorPrimary }} />
          ) : (
            <CheckCircleOutlined style={{ fontSize: 20, color: token.colorSuccess }} />
          )}
          <span style={{ fontSize: 18, fontWeight: 600 }}>
            {editingPenalties ? "Penalty Shootout" : "Complete Match"}
          </span>
        </Space>
      }
      open={open}
      onOk={handleOk}
      onCancel={onCancel}
      confirmLoading={isLoading}
      okText={editingPenalties ? "Save" : "Complete Match"}
      okButtonProps={{
        style: { borderRadius: 8, height: 40 },
        icon: editingPenalties ? undefined : <CheckCircleOutlined />,
        danger: !editingPenalties,
        disabled: !!shootoutError,
      }}
      cancelButtonProps={{ style: { borderRadius: 8, height: 40 } }}
      width={500}
    >
      <div
        style={{
          padding: "12px 16px",
          background: token.colorWarningBg,
          borderRadius: 8,
          marginTop: 8,
          border: `1px solid ${token.colorWarningBorder}`,
        }}
      >
        <Text type="secondary" style={{ fontSize: 12, color: token.colorTextSecondary }}>
          <strong>Match:</strong> {fixture.homeTeamName} {fixture.homeTeamScore} - {fixture.awayTeamScore} {fixture.awayTeamName}
          <br />
          {startedAt && (
            <>
              <strong>Started at:</strong> {startedAt}
              <br />
            </>
          )}
          {!editingPenalties && played && (
            <>
              <strong>Played:</strong> {played}
              {fixture.matchStatus === "PAUSED" ? " (paused)" : ""}
              <br />
            </>
          )}
          {editingPenalties ? (
            <>
              <strong>Note:</strong> Only the shootout changes; the score stays the recorded goals.
            </>
          ) : (
            <>
              <strong>Note:</strong> The final score is the recorded goals. Completing stops the clock and
              finalizes the result.
            </>
          )}
        </Text>
      </div>

      {shootoutAllowed && (
        <div
          style={{
            marginTop: 16,
            padding: "12px 16px",
            borderRadius: 8,
            border: `1px solid ${token.colorBorderSecondary}`,
          }}
        >
          <Checkbox
            checked={decidedOnPenalties}
            onChange={(e) => setDecidedOnPenalties(e.target.checked)}
          >
            <Text strong>Decided on penalties</Text>
          </Checkbox>
          {decidedOnPenalties && (
            <div style={{ marginTop: 12 }}>
              <Space size={12} align="center" wrap>
                <Space direction="vertical" size={2}>
                  <Text type="secondary" style={{ fontSize: 12 }}>{fixture.homeTeamName}</Text>
                  <InputNumber
                    min={0}
                    max={99}
                    precision={0}
                    value={homePens}
                    onChange={(value) => setHomePens(value == null ? null : Number(value))}
                    style={{ width: 96 }}
                    autoFocus
                  />
                </Space>
                <Text strong style={{ marginTop: 18 }}>–</Text>
                <Space direction="vertical" size={2}>
                  <Text type="secondary" style={{ fontSize: 12 }}>{fixture.awayTeamName}</Text>
                  <InputNumber
                    min={0}
                    max={99}
                    precision={0}
                    value={awayPens}
                    onChange={(value) => setAwayPens(value == null ? null : Number(value))}
                    style={{ width: 96 }}
                  />
                </Space>
              </Space>
              {shootoutError && (
                <div style={{ marginTop: 8 }}>
                  <Text type="danger" style={{ fontSize: 12 }}>{shootoutError}</Text>
                </div>
              )}
            </div>
          )}
          {editingPenalties && !decidedOnPenalties && hasPenaltyShootout(fixture) && (
            <div style={{ marginTop: 8 }}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                Saving removes the shootout; the match stays a draw.
              </Text>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
