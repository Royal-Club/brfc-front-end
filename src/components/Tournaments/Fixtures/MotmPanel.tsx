import React, { useEffect, useMemo, useRef, useState } from "react";
import { Alert, Button, Input, Modal, Select, Spin, message } from "antd";
import { HistoryOutlined, ReloadOutlined, StarFilled, UndoOutlined } from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import {
    useGetMatchPointsQuery,
    useRecalculateMatchPointsMutation,
    useResetMotmMutation,
    useSelectMotmMutation,
    useShareMotmMutation,
} from "../../../state/features/points/pointsSlice";
import { IMatchPlayerPoints, IMatchPoints, MotmStatus } from "../../../state/features/points/pointsTypes";
import usePlayerPhotos from "../../../hooks/usePlayerPhotos";
import { formatMatchDate } from "../../../utils/matchTime";
import { normalizeErrorMessage } from "../../../utils/normalizeErrorMessage";
import AwardBadge from "../../Awards/AwardBadge";
import PointsAuditModal from "../../Rankings/PointsAuditModal";
import { Face } from "../../Rankings/RankingRows";
import { andList, signed } from "../../Rankings/pointsUtils";
import "../../Rankings/Rankings.css";

const STATUS: Record<MotmStatus, { label: string; tone: string }> = {
    AUTO: { label: "By the rules", tone: "PUBLISHED" },
    TIE_PENDING: { label: "Decision needed", tone: "NEEDS_DECISION" },
    ADMIN_TIEBREAK: { label: "Tie settled by scorer", tone: "DRAFT" },
    ADMIN_SHARED: { label: "Shared by scorer", tone: "DRAFT" },
    ADMIN_OVERRIDE: { label: "Overridden", tone: "NEEDS_DECISION" },
    NO_CANDIDATES: { label: "No players", tone: "NONE" },
};

/** Individual points: the Man of the Match basis, without the bonus itself. */
const individualOf = (p: IMatchPlayerPoints) =>
    p.breakdown.filter((l) => l.countsForMotm).reduce((sum, l) => sum + l.points, 0);

/** The award's own points, from the breakdown (motmPoints is the individual total, not the bonus). */
const motmBonus = (p: IMatchPlayerPoints) => p.breakdown.find((l) => l.key === "MOTM")?.points ?? 0;

const SHOWN = 6;

function ChooseModal({
    points,
    initial,
    onClose,
    onShare,
}: {
    points: IMatchPoints;
    initial: number | null;
    onClose: () => void;
    /** Shares the award between the level players instead; offered while the rules leave a tie. */
    onShare: () => void;
}) {
    const [playerId, setPlayerId] = useState<number | null>(initial);
    const [note, setNote] = useState("");
    const [selectMotm, { isLoading }] = useSelectMotmMutation();
    const tie = points.tiedPlayerIds.length > 1;
    const settlesTie = playerId != null && points.tiedPlayerIds.includes(playerId);
    const override = playerId != null && !settlesTie && playerId !== points.autoWinnerId;
    const autoName = points.players.find((p) => p.playerId === points.autoWinnerId)?.playerName;

    const save = async () => {
        if (playerId == null) return;
        try {
            await selectMotm({ matchId: points.matchId, playerId, note: note.trim() || undefined }).unwrap();
            message.success("Man of the Match saved");
            onClose();
        } catch (error) {
            message.error(normalizeErrorMessage(error, "Could not save the Man of the Match"));
        }
    };

    return (
        <Modal
            open
            title="Choose the Man of the Match"
            okText="Save"
            onOk={save}
            onCancel={onClose}
            okButtonProps={{ disabled: playerId == null || (override && !note.trim()), loading: isLoading }}
        >
            <Select
                style={{ width: "100%", marginTop: 4 }}
                showSearch
                optionFilterProp="label"
                placeholder="Player"
                value={playerId ?? undefined}
                onChange={(v: number) => setPlayerId(v)}
                options={points.players.map((p) => ({
                    value: p.playerId,
                    label: `${p.playerName} · ${p.teamName} · ${individualOf(p)} individual pts${p.tied ? " · level" : ""}`,
                }))}
            />
            {tie && !override && (
                <p style={{ margin: "10px 0 0" }}>
                    The rules leave {points.tiedPlayerIds.length} players level. Picking one of them settles the tie, or{" "}
                    <button type="button" className="rk-link" style={{ marginLeft: 0 }} onClick={onShare}>
                        share the award between all {points.tiedPlayerIds.length}
                    </button>
                    .
                </p>
            )}
            {override && (
                <Alert
                    style={{ marginTop: 10 }}
                    type="warning"
                    showIcon
                    message={
                        autoName
                            ? `This overrides the rules, which name ${autoName}.`
                            : "This overrides the rules."
                    }
                    description="The override stays while the player is still in the match. Say why: it is kept in the history."
                />
            )}
            <Input.TextArea
                style={{ marginTop: 10 }}
                rows={2}
                maxLength={500}
                showCount
                placeholder={override ? "Why (required)" : "Note (optional)"}
                value={note}
                onChange={(e) => setNote(e.target.value)}
            />
        </Modal>
    );
}

/** Shares the award between every player the rules leave level: each is a Man of the Match, with the bonus. */
function ShareModal({ points, tied, onClose }: { points: IMatchPoints; tied: IMatchPlayerPoints[]; onClose: () => void }) {
    const [note, setNote] = useState("");
    const [shareMotm, { isLoading }] = useShareMotmMutation();

    const save = async () => {
        try {
            await shareMotm({ matchId: points.matchId, note: note.trim() || undefined }).unwrap();
            message.success("Man of the Match shared");
            onClose();
        } catch (error) {
            message.error(normalizeErrorMessage(error, "Could not share the Man of the Match"));
        }
    };

    return (
        <Modal
            open
            title="Share the Man of the Match"
            okText={`Share between ${tied.length}`}
            onOk={save}
            onCancel={onClose}
            okButtonProps={{ loading: isLoading }}
        >
            <p style={{ margin: "4px 0 0" }}>
                {andList(tied.map((p) => p.playerName))} are level on every rule. Each becomes Man of the Match, with the
                award&apos;s bonus points and a Man of the Match badge.
            </p>
            <p className="rk-faint" style={{ margin: "6px 0 0", fontSize: 12 }}>
                If a correction later changes who is level, the share is dropped and the rules decide again.
            </p>
            <Input.TextArea
                style={{ marginTop: 10 }}
                rows={2}
                maxLength={500}
                showCount
                placeholder="Note (optional)"
                value={note}
                onChange={(e) => setNote(e.target.value)}
            />
        </Modal>
    );
}

interface Props {
    matchId: number;
    /** Changes whenever the events or the match state do, so the race is worked out again. */
    eventsKey: string;
    canConduct: boolean;
}

/**
 * Man of the Match on the match page: who, why (the rule that decided it), everyone's points, and
 * for whoever runs matches the tie pick, the override, a recalculation and the history.
 */
export default function MotmPanel({ matchId, eventsKey, canConduct }: Props) {
    const navigate = useNavigate();
    const photos = usePlayerPhotos();
    const { data: points, isLoading, refetch } = useGetMatchPointsQuery({ matchId });
    const [resetMotm, { isLoading: resetting }] = useResetMotmMutation();
    const [recalculate, { isLoading: recalculating }] = useRecalculateMatchPointsMutation();
    const [choosing, setChoosing] = useState<number | null | false>(false);
    const [sharing, setSharing] = useState(false);
    const [history, setHistory] = useState(false);
    const [expanded, setExpanded] = useState<number | null>(null);
    const [showAll, setShowAll] = useState(false);

    // Recorded events change the points; the server works them out again on every read.
    const firstKey = useRef(eventsKey);
    useEffect(() => {
        if (eventsKey !== firstKey.current) {
            firstKey.current = eventsKey;
            refetch();
        }
    }, [eventsKey, refetch]);

    const tied = useMemo(
        () => (points ? points.players.filter((p) => points.tiedPlayerIds.includes(p.playerId)) : []),
        [points],
    );

    if (isLoading) {
        return (
            <section className="rk-panel rk-empty" aria-label="Man of the Match">
                <Spin />
            </section>
        );
    }
    if (!points) return null;

    const completed = !points.provisional;
    const winner = points.motm;
    // Shared: every one of them a Man of the Match. Older servers send no winners.
    const shared = completed && (points.winners?.length ?? 0) > 1 ? points.winners : [];
    const status = points.status ? STATUS[points.status] : null;
    const rows = showAll ? points.players : points.players.slice(0, SHOWN);
    const autoName = points.players.find((p) => p.playerId === points.autoWinnerId)?.playerName;

    const reset = () =>
        Modal.confirm({
            title: "Go back to the rules?",
            content: autoName
                ? `The hand-made decision is removed and the rules decide again (they name ${autoName}).`
                : "The hand-made decision is removed and the rules decide again.",
            okText: "Back to the rules",
            onOk: async () => {
                try {
                    await resetMotm({ matchId }).unwrap();
                    message.success("Back to the rules");
                } catch (error) {
                    message.error(normalizeErrorMessage(error, "Could not reset the pick"));
                }
            },
        });

    const runRecalculate = async () => {
        try {
            await recalculate({ matchId }).unwrap();
            message.success("Points recalculated from the recorded events");
        } catch (error) {
            message.error(normalizeErrorMessage(error, "Could not recalculate the match"));
        }
    };

    return (
        <section className="rk-panel" aria-label="Man of the Match">
            <div className="rk-phead">
                <StarFilled className="rk-motm-star" aria-hidden />
                <h2>Man of the Match</h2>
                <span className="rk-phead__meta">
                    {points.provisional ? (
                        <span className="rk-award__status rk-status--DRAFT">Live race</span>
                    ) : (
                        status && <span className={`rk-award__status rk-status--${status.tone}`}>{status.label}</span>
                    )}
                </span>
            </div>

            {shared.length > 1 ? (
                <div className="rk-award__head" style={{ paddingBottom: 4 }}>
                    <span style={{ display: "flex", flex: "none" }}>
                        {shared.map((p, i) => (
                            <AwardBadge
                                key={p.playerId}
                                type="MAN_OF_THE_MATCH"
                                label="Man of the Match"
                                size={72}
                                portrait={{ src: photos[p.playerId], name: p.playerName }}
                                className={i > 0 ? "rk-shared-badge" : undefined}
                                decorative
                            />
                        ))}
                    </span>
                    <div style={{ minWidth: 0 }}>
                        <span className="rk-award__kicker">
                            Shared Man of the Match{motmBonus(shared[0]) ? ` · ${signed(motmBonus(shared[0]))} bonus each` : ""}
                        </span>
                        <h3 className="rk-award__title" style={{ fontSize: 18 }}>
                            {andList(shared.map((p) => p.playerName))}
                        </h3>
                        <span className="rk-faint" style={{ fontSize: 12 }}>
                            Level on every rule · {individualOf(shared[0])} individual pts each
                        </span>
                    </div>
                </div>
            ) : winner ? (
                <div className="rk-award__head" style={{ paddingBottom: 4 }}>
                    {/* The award once it is decided; while the match runs, only the leader's face. */}
                    {points.provisional ? (
                        <span className="rk-place__photo" style={{ ["--medal" as string]: "#D4AF37", flex: "none" }}>
                            <Face src={photos[winner.playerId]} name={winner.playerName} size={52} />
                        </span>
                    ) : (
                        <AwardBadge
                            type="MAN_OF_THE_MATCH"
                            label="Man of the Match"
                            size={92}
                            portrait={{ src: photos[winner.playerId], name: winner.playerName }}
                            decorative
                        />
                    )}
                    <div style={{ minWidth: 0 }}>
                        <span className="rk-award__kicker">
                            {points.provisional
                                ? "Leading now"
                                : `Man of the Match${motmBonus(winner) ? ` · ${signed(motmBonus(winner))} bonus` : ""}`}
                        </span>
                        <h3 className="rk-award__title" style={{ fontSize: 18 }}>
                            {winner.playerName}
                        </h3>
                        <span className="rk-faint" style={{ fontSize: 12 }}>
                            {winner.teamName} · {individualOf(winner)} individual pts · {winner.totalPoints} pts in all
                        </span>
                    </div>
                </div>
            ) : (
                tied.length > 1 && (
                    <div className="rk-award__head" style={{ paddingBottom: 4 }}>
                        <div>
                            <span className="rk-award__kicker">{points.provisional ? "Level now" : "Waiting for the scorer"}</span>
                            <h3 className="rk-award__title" style={{ fontSize: 16 }}>
                                {tied.map((p) => p.playerName).join(", ")}
                            </h3>
                        </div>
                    </div>
                )
            )}

            {winner && (
                <div className="rk-calc" aria-label="How the Man of the Match was worked out">
                    {winner.breakdown
                        .filter((line) => line.countsForMotm)
                        .map((line) => (
                            <div key={line.key}>
                                <span>
                                    {line.label} ({line.count} × {signed(line.unitPoints)})
                                </span>
                                <b className={line.points < 0 ? "rk-neg" : undefined}>{signed(line.points)}</b>
                            </div>
                        ))}
                    {!winner.breakdown.some((line) => line.countsForMotm) && (
                        <div>
                            <span className="rk-faint">No goals, assists, saves or cards</span>
                            <b>0</b>
                        </div>
                    )}
                    <div className="rk-calc__total">
                        <span>Individual points</span>
                        <span>{individualOf(winner)}</span>
                    </div>
                </div>
            )}

            {points.explanation && <p className="rk-note">{points.explanation}</p>}

            {points.manual && (
                <p className="rk-note">
                    {points.manual.kind === "OVERRIDE" ? "Overridden" : points.manual.kind === "SHARE" ? "Shared" : "Picked"} by{" "}
                    {points.manual.byName}
                    {points.manual.at ? `, ${formatMatchDate(points.manual.at)}` : ""}
                    {points.manual.kind === "OVERRIDE" && autoName ? `. The rules name ${autoName}.` : "."}
                    {points.manual.note ? ` "${points.manual.note}"` : ""}
                </p>
            )}

            {completed && canConduct && points.status === "TIE_PENDING" && tied.length > 1 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: "8px 14px 0" }}>
                    {tied.map((p) => (
                        <Button key={p.playerId} size="small" type="primary" onClick={() => setChoosing(p.playerId)}>
                            Pick {p.playerName}
                        </Button>
                    ))}
                    <Button size="small" onClick={() => setSharing(true)}>
                        Share between all {tied.length}
                    </Button>
                </div>
            )}

            {points.players.length === 0 ? (
                <div className="rk-empty">Nobody is on either roster yet.</div>
            ) : (
                <ol className="rk-rows" style={{ marginTop: 6 }} aria-label="Players by the Man of the Match rules">
                    {rows.map((p) => {
                        const open = expanded === p.playerId;
                        return (
                            <li key={p.playerId}>
                                <button
                                    type="button"
                                    className="rk-row"
                                    style={{ gridTemplateColumns: "28px 28px minmax(0,1fr) 58px" }}
                                    aria-expanded={open}
                                    onClick={() => setExpanded(open ? null : p.playerId)}
                                >
                                    <span className={`rk-rank${p.motm ? " rk-rank--1" : ""}`} style={{ width: 26, height: 26 }}>
                                        {p.motmRank}
                                    </span>
                                    <Face src={photos[p.playerId]} name={p.playerName} size={28} />
                                    <span className="rk-who">
                                        <b>
                                            {p.playerName}
                                            {p.tied && <span className="rk-tie">Level</span>}
                                        </b>
                                        <small>
                                            {p.teamName} · {p.totalPoints} pts in all
                                        </small>
                                    </span>
                                    {/* The order is by individual points, so that is the figure shown. */}
                                    <span className="rk-val" title="Individual points: the Man of the Match basis">
                                        <b style={{ fontSize: 16 }}>{signed(individualOf(p)).replace("+", "")}</b>
                                        <small>individual</small>
                                    </span>
                                </button>
                                {open && (
                                    <table className="rk-break" style={{ margin: "2px 0 6px" }}>
                                        <tbody>
                                            {p.breakdown.map((line) => (
                                                <tr key={line.key}>
                                                    <td>
                                                        {line.label}
                                                        {line.countsForMotm && <span className="rk-break__motm">MOTM</span>}
                                                        {line.note && <span className="rk-break__note">{line.note}</span>}
                                                    </td>
                                                    <td className="num">{line.count}×</td>
                                                    <td className={`num ${line.points > 0 ? "pos" : line.points < 0 ? "neg" : "zero"}`}>
                                                        {signed(line.points)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                )}
                            </li>
                        );
                    })}
                </ol>
            )}

            <div className="rk-award__foot">
                {points.players.length > SHOWN && (
                    <button type="button" className="rk-link" style={{ marginLeft: 0 }} onClick={() => setShowAll((v) => !v)}>
                        {showAll ? "Fewer players" : `All ${points.players.length} players`}
                    </button>
                )}
                {points.provisional && <span>Settled at full time.</span>}
                <span style={{ marginLeft: "auto", display: "flex", flexWrap: "wrap", gap: 6 }}>
                    <Button size="small" type="text" onClick={() => navigate("/dashboard")}>
                        Rankings
                    </Button>
                    {completed && canConduct && (
                        <>
                            <Button size="small" onClick={() => setChoosing(points.motm?.playerId ?? null)}>
                                {points.manual ? "Change" : "Choose"}
                            </Button>
                            {points.manual && (
                                <Button size="small" icon={<UndoOutlined />} loading={resetting} onClick={reset}>
                                    Rules
                                </Button>
                            )}
                            <Button
                                size="small"
                                icon={<ReloadOutlined />}
                                loading={recalculating}
                                onClick={runRecalculate}
                                aria-label="Recalculate this match"
                                title="Recalculate from the recorded events"
                            />
                            <Button
                                size="small"
                                type="text"
                                icon={<HistoryOutlined />}
                                aria-label="Man of the Match history"
                                onClick={() => setHistory(true)}
                            />
                        </>
                    )}
                </span>
            </div>

            {choosing !== false && (
                <ChooseModal
                    points={points}
                    initial={choosing}
                    onClose={() => setChoosing(false)}
                    onShare={() => {
                        setChoosing(false);
                        setSharing(true);
                    }}
                />
            )}
            {sharing && <ShareModal points={points} tied={tied} onClose={() => setSharing(false)} />}
            <PointsAuditModal open={history} matchId={matchId} onClose={() => setHistory(false)} />
        </section>
    );
}
