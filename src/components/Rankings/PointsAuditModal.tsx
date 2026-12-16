import React from "react";
import { Modal, Spin } from "antd";
import { useGetPointsAuditQuery } from "../../state/features/points/pointsSlice";
import { PointsAuditAction } from "../../state/features/points/pointsTypes";
import { formatMatchDate } from "../../utils/matchTime";
import { monthLabel } from "./pointsUtils";

const ACTION_LABEL: Record<PointsAuditAction, string> = {
    MOTM_SELECTED: "Man of the Match chosen",
    MOTM_SHARED: "Man of the Match shared",
    MOTM_OVERRIDDEN: "Man of the Match overridden",
    MOTM_RESET: "Back to the rules",
    MOTM_PICK_LAPSED: "Earlier pick no longer applies",
    MATCH_RECALCULATED: "Match recalculated",
    PLAYER_REMOVED_FROM_TEAM: "Player taken off the team",
    ALL_RECALCULATED: "All points recalculated",
    MONTH_CALCULATED: "Month calculated",
    MONTH_TIE_RESOLVED: "Tie settled",
    MONTH_PUBLISHED: "Published",
    MONTH_REPUBLISHED: "Republished",
    MONTH_ANNOUNCED: "Announced to players",
};

interface Props {
    open: boolean;
    onClose: () => void;
    matchId?: number;
    month?: string;
}

/** Who changed what, for a match's Man of the Match or a month's award; newest first. */
export default function PointsAuditModal({ open, onClose, matchId, month }: Props) {
    const { data, isFetching } = useGetPointsAuditQuery({ matchId, month }, { skip: !open });
    const title = month ? `History · ${monthLabel(month)}` : matchId ? "Man of the Match history" : "Points history";
    return (
        <Modal open={open} onCancel={onClose} footer={null} title={title} destroyOnClose>
            {isFetching && !data ? (
                <div style={{ textAlign: "center", padding: 24 }}>
                    <Spin />
                </div>
            ) : !data?.length ? (
                <div className="rk-empty">Nothing has been changed by hand here yet.</div>
            ) : (
                <ul className="rk-audit">
                    {data.map((entry) => (
                        <li key={entry.id}>
                            <b>
                                {ACTION_LABEL[entry.action] ?? entry.action}
                                {entry.playerName ? ` · ${entry.playerName}` : ""}
                            </b>
                            {entry.details && <div>{entry.details}</div>}
                            <span className="rk-faint">
                                {entry.performedByName} · {formatMatchDate(entry.performedAt)}
                            </span>
                        </li>
                    ))}
                </ul>
            )}
        </Modal>
    );
}
