import React from "react";
import { Avatar } from "antd";
import { initialsOf } from "../Tournaments/squadUtils";
import type { ContributionRow } from "./contributionModel";
import styles from "./PlayerCollectionMetricsTable.module.css";

/** Photo or initials; the ring turns amber while the player is Due this month. */
const ContributionAvatar: React.FC<{ row: ContributionRow; size: number }> = ({ row, size }) => {
    const ring = row.dueNow ? "#F5A54A" : row.active ? "rgba(198, 161, 91, 0.55)" : "rgba(255, 255, 255, 0.2)";
    return (
        <Avatar size={size} src={row.photo} className={styles.avatar} style={{ borderColor: ring, fontSize: size * 0.38 }}>
            {initialsOf(row.name)}
        </Avatar>
    );
};

export default ContributionAvatar;
