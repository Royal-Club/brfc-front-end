import React, { useEffect, useMemo, useState } from "react";
import { Button, Modal, Spin, message } from "antd";
import { ArrowDownOutlined, ArrowUpOutlined, HistoryOutlined } from "@ant-design/icons";
import {
    useCalculateAwardMutation,
    useGetAwardQuery,
    useOrderAwardTieMutation,
    usePublishAwardMutation,
} from "../../state/features/points/pointsSlice";
import { IMonthlyAward, IRankingRow } from "../../state/features/points/pointsTypes";
import { normalizeErrorMessage } from "../../utils/normalizeErrorMessage";
import PointsAuditModal from "./PointsAuditModal";
import { AwardStatus, Chip, Face } from "./RankingRows";
import { MEDAL_COLOR, currentClubMonth, monthLabel, recentMonths, shiftMonth } from "./pointsUtils";

type Photos = Record<number, string | undefined>;

/** Groups of players level on every rule for a podium place, which only an admin can order. */
const undecidedGroups = (rows: IRankingRow[]): IRankingRow[][] => {
    const byRank = new Map<number, IRankingRow[]>();
    rows.filter((r) => r.tied && r.rank <= 3).forEach((r) => byRank.set(r.rank, [...(byRank.get(r.rank) ?? []), r]));
    return Array.from(byRank.entries())
        .sort(([a], [b]) => a - b)
        .map(([, group]) => group);
};

function TieOrderModal({ month, photos, onClose }: { month: string; photos: Photos; onClose: () => void }) {
    const { data: award, isFetching } = useGetAwardQuery({ month });
    const [orderTie, { isLoading: saving }] = useOrderAwardTieMutation();
    const group = useMemo(() => (award ? undecidedGroups(award.rankings)[0] ?? null : null), [award]);
    const [order, setOrder] = useState<IRankingRow[]>([]);

    // A new group (the next one, once this one is saved) starts in the rules' own order.
    const groupKey = group?.map((r) => r.playerId).join(",") ?? "";
    useEffect(() => {
        setOrder(group ?? []);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [groupKey]);

    const move = (from: number, to: number) => {
        if (to < 0 || to >= order.length) return;
        const next = [...order];
        const [row] = next.splice(from, 1);
        next.splice(to, 0, row);
        setOrder(next);
    };

    const save = async () => {
        try {
            const saved = await orderTie({ month, playerIds: order.map((r) => r.playerId as number) }).unwrap();
            message.success("Order saved");
            if (!undecidedGroups(saved.rankings).length) onClose();
        } catch (error) {
            message.error(normalizeErrorMessage(error, "Could not save the order"));
        }
    };

    return (
        <Modal
            open
            onCancel={onClose}
            title={`Decide the order · ${monthLabel(month)}`}
            okText="Save order"
            onOk={save}
            okButtonProps={{ disabled: !group, loading: saving }}
        >
            {isFetching && !award ? (
                <div style={{ textAlign: "center", padding: 24 }}>
                    <Spin />
                </div>
            ) : !group ? (
                <div className="rk-empty">Nobody is level for a podium place any more.</div>
            ) : (
                <>
                    <p style={{ margin: 0 }}>
                        These players are level for place {group[0].rank} on points, goals, assists, Man of the Match
                        awards, hat-tricks, penalty saves and cards. Put them in the order they should finish.
                    </p>
                    <ol className="rk-order">
                        {order.map((row, i) => {
                            const place = group[0].rank + i;
                            return (
                                <li key={row.playerId}>
                                    <span
                                        className="rk-rank"
                                        style={place <= 3 ? { background: MEDAL_COLOR[place - 1], color: "#0E1830" } : undefined}
                                    >
                                        {place}
                                    </span>
                                    <Face src={row.playerId != null ? photos[row.playerId] : undefined} name={row.playerName} size={30} />
                                    <b>{row.playerName}</b>
                                    <Chip label="Pts" value={row.points} />
                                    <Button
                                        size="small"
                                        icon={<ArrowUpOutlined />}
                                        aria-label={`Move ${row.playerName} up`}
                                        disabled={i === 0}
                                        onClick={() => move(i, i - 1)}
                                    />
                                    <Button
                                        size="small"
                                        icon={<ArrowDownOutlined />}
                                        aria-label={`Move ${row.playerName} down`}
                                        disabled={i === order.length - 1}
                                        onClick={() => move(i, i + 1)}
                                    />
                                </li>
                            );
                        })}
                    </ol>
                </>
            )}
        </Modal>
    );
}

const podiumNames = (award: IMonthlyAward) =>
    award.podium
        .slice(0, 3)
        .map((r) => (
            <span key={r.position}>
                <span className="rk-dot" style={{ ["--medal" as string]: MEDAL_COLOR[r.position - 1] }} />
                {r.playerName} <span className="rk-faint">{r.points}</span>
                {r.tied ? <span className="rk-tie">Level</span> : null}
            </span>
        ));

interface Props {
    awards: IMonthlyAward[];
    photos: Photos;
    onView: (month: string) => void;
}

/**
 * Every finished month and what has been done with it: calculate, settle a tie, publish. Months
 * close on their own shortly after they end; this is for corrections and ties.
 */
export default function AwardAdminPanel({ awards, photos, onView }: Props) {
    const [calculate, { isLoading: calculating, originalArgs: calculatingArgs }] = useCalculateAwardMutation();
    const [publish, { isLoading: publishing, originalArgs: publishingArgs }] = usePublishAwardMutation();
    const [ordering, setOrdering] = useState<string | null>(null);
    const [history, setHistory] = useState<string | null>(null);

    const byMonth = useMemo(() => new Map(awards.map((a) => [a.month, a])), [awards]);
    const months = useMemo(() => {
        const finished = recentMonths(6, shiftMonth(currentClubMonth(), -1));
        return Array.from(new Set([...finished, ...awards.map((a) => a.month)])).sort().reverse();
    }, [awards]);

    const runCalculate = (month: string, award?: IMonthlyAward) => {
        const go = async () => {
            try {
                const result = await calculate({ month }).unwrap();
                message.success(
                    result.status === "NEEDS_DECISION"
                        ? `${monthLabel(month)} calculated: players are level, decide the order`
                        : `${monthLabel(month)} calculated`,
                );
            } catch (error) {
                message.error(normalizeErrorMessage(error, "Could not calculate the month"));
            }
        };
        if (award?.status === "PUBLISHED") {
            Modal.confirm({
                title: `Recalculate ${monthLabel(month)}?`,
                content:
                    "The published award is taken down until you publish it again. Use this after correcting match " +
                    "statistics. All-time points are not affected.",
                okText: "Recalculate",
                onOk: go,
            });
        } else {
            go();
        }
    };

    const runPublish = (award: IMonthlyAward) => {
        const again = award.publishCount > 0;
        Modal.confirm({
            title: `${again ? "Republish" : "Publish"} ${monthLabel(award.month)}?`,
            content: award.announcedAt
                ? "Players see the corrected podium. They were notified the first time, so no new notification is sent."
                : "Every player sees the podium and gets a notification.",
            okText: again ? "Republish" : "Publish",
            onOk: async () => {
                try {
                    await publish({ month: award.month }).unwrap();
                    message.success(`${monthLabel(award.month)} ${again ? "republished" : "published"}`);
                } catch (error) {
                    message.error(normalizeErrorMessage(error, "Could not publish the month"));
                }
            },
        });
    };

    return (
        <section className="rk-panel rk-admin" aria-label="Manage monthly awards">
            <div className="rk-phead">
                <h2>Manage monthly awards</h2>
                <span className="rk-phead__meta">Admins only</span>
            </div>
            <p className="rk-note">
                Each month is calculated and published on its own shortly after it ends, on club time. Recalculate after
                correcting statistics; a month with players level for a podium place waits for you to decide the order.
            </p>
            <div style={{ padding: "6px 0 4px" }}>
                {months.map((month) => {
                    const award = byMonth.get(month);
                    const busyCalc = calculating && calculatingArgs?.month === month;
                    const busyPub = publishing && publishingArgs?.month === month;
                    return (
                        <div className="rk-arow" key={month}>
                            <span className="rk-arow__month">
                                <b>{monthLabel(month)}</b>
                                <AwardStatus status={award?.status ?? null} />
                            </span>
                            <span className="rk-arow__actions">
                                {award && (
                                    <Button size="small" type="text" onClick={() => onView(month)}>
                                        View
                                    </Button>
                                )}
                                <Button size="small" loading={busyCalc} onClick={() => runCalculate(month, award)}>
                                    {award ? "Recalculate" : "Calculate"}
                                </Button>
                                {award?.status === "NEEDS_DECISION" && (
                                    <Button size="small" type="primary" onClick={() => setOrdering(month)}>
                                        Decide order
                                    </Button>
                                )}
                                {award?.status === "DRAFT" && (
                                    <Button size="small" type="primary" loading={busyPub} onClick={() => runPublish(award)}>
                                        {award.publishCount > 0 ? "Republish" : "Publish"}
                                    </Button>
                                )}
                                <Button
                                    size="small"
                                    type="text"
                                    icon={<HistoryOutlined />}
                                    aria-label={`History of ${monthLabel(month)}`}
                                    onClick={() => setHistory(month)}
                                />
                            </span>
                            <span className="rk-arow__summary rk-month__names">
                                {award ? (
                                    award.podium.length ? (
                                        podiumNames(award)
                                    ) : (
                                        <span className="rk-faint">No points this month</span>
                                    )
                                ) : (
                                    <span className="rk-faint">Not calculated</span>
                                )}
                            </span>
                        </div>
                    );
                })}
            </div>

            {ordering && <TieOrderModal month={ordering} photos={photos} onClose={() => setOrdering(null)} />}
            <PointsAuditModal open={history !== null} month={history ?? undefined} onClose={() => setHistory(null)} />
        </section>
    );
}
