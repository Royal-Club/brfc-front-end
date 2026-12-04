import React from "react";
import { CheckOutlined } from "@ant-design/icons";
import ContributionAvatar from "./ContributionAvatar";
import { ContributionCell, ContributionRow, MONTHS, cellTitle, taka } from "./contributionModel";
import styles from "./PlayerCollectionMetricsTable.module.css";

interface PlayerCollectionMobileViewProps {
    rows: ContributionRow[];
    year: number | null;
    /** Index of the current month in the selected year, or -1. */
    nowIndex: number;
    /** The usual monthly fee; other amounts are written out. */
    usual: number | null;
}

/** 1k, 1.5k, 500: the strip's cells are too small for full amounts. */
const tinyAmount = (n: number) => (n >= 1000 ? `${Math.round(n / 100) / 10}k` : String(n));

const StripCell: React.FC<{ cell: ContributionCell; usual: number | null; isNow: boolean; year: number | null }> = ({
    cell,
    usual,
    isNow,
    year,
}) => {
    const stateClass = {
        paid: styles.stripPaid,
        due: styles.stripDue,
        hold: styles.stripHold,
        future: styles.stripFuture,
        none: styles.stripNone,
    }[cell.state];

    return (
        <div className={`${styles.stripCell}${isNow ? ` ${styles.stripNow}` : ""}`} title={cellTitle(cell, year)}>
            <span className={`${styles.stripMark} ${stateClass}`}>
                {cell.state === "paid" ? (
                    cell.amount === usual ? <CheckOutlined /> : tinyAmount(cell.amount)
                ) : cell.state === "due" ? (
                    "!"
                ) : null}
            </span>
            <span className={styles.stripLabel}>{MONTHS[cell.month - 1].charAt(0)}</span>
        </div>
    );
};

/** Phone layout: a card per player with the year as a strip of twelve months. */
const PlayerCollectionMobileView: React.FC<PlayerCollectionMobileViewProps> = ({ rows, year, nowIndex, usual }) => (
    <div className={styles.cards}>
        {rows.map((row) => (
            <div key={row.id} className={`${styles.card}${row.active ? "" : ` ${styles.rowInactive}`}`}>
                <div className={styles.cardHead}>
                    <ContributionAvatar row={row} size={36} />
                    <div className={styles.playerText}>
                        <span className={styles.playerName}>{row.name}</span>
                        <span className={styles.playerSub}>
                            {!row.active && <span className={styles.inactiveTag}>Inactive</span>}
                            {row.dueNow ? (
                                <span className={styles.dueText}>Due this month</span>
                            ) : row.paidMonths ? (
                                `${row.paidMonths} ${row.paidMonths === 1 ? "month" : "months"} paid`
                            ) : (
                                "No payments yet"
                            )}
                        </span>
                    </div>
                    <span className={styles.cardTotal}>{row.total ? <>৳ {taka(row.total)}</> : "—"}</span>
                </div>
                <div className={styles.strip}>
                    {row.cells.map((cell, i) => (
                        <StripCell key={cell.month} cell={cell} usual={usual} isNow={i === nowIndex} year={year} />
                    ))}
                </div>
            </div>
        ))}
    </div>
);

export default PlayerCollectionMobileView;
