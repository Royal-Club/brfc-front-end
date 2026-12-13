import React, { useState } from "react";
import { Button, Modal } from "antd";
import { StarOutlined } from "@ant-design/icons";
import { useGetPendingMotmQuery } from "../../state/features/points/pointsSlice";
import { IPendingMotm } from "../../state/features/points/pointsTypes";
import { formatMatchDate } from "../../utils/matchTime";

/** "Match 3 · Royal Blue v Royal Gold", or just the teams for a match without a number. */
export const pendingTitle = (m: IPendingMotm) =>
    [m.matchOrder ? `Match ${m.matchOrder}` : null, `${m.homeTeamName} v ${m.awayTeamName}`].filter(Boolean).join(" · ");

interface Props {
    /** Opens the match's page, where its Man of the Match is picked or shared. */
    onOpen: (matchId: number) => void;
}

/**
 * For whoever runs matches: the completed matches whose Man of the Match still waits for a pick,
 * because the rules left players level. A button with their number in the toolbar, while there are
 * any, opens the list; each match opens its page, where the pick or the share is made.
 */
export default function MotmPendingList({ onOpen }: Props) {
    const [open, setOpen] = useState(false);
    const { data: pending = [] } = useGetPendingMotmQuery();

    if (pending.length === 0) return null;

    return (
        <>
            <Button
                className="rk-tool rk-tool--alert"
                icon={<StarOutlined />}
                onClick={() => setOpen(true)}
                aria-label={`Needs a pick: ${pending.length} ${pending.length === 1 ? "match" : "matches"} without a Man of the Match`}
            >
                Needs a pick
                <span className="rk-tool__count" aria-hidden>
                    {pending.length}
                </span>
            </Button>
            <Modal open={open} title="Man of the Match: needs a pick" footer={null} onCancel={() => setOpen(false)}>
                <p className="rk-faint" style={{ margin: "0 0 10px", fontSize: 12.5 }}>
                    The rules left players level on every rule in these matches. Open one to pick a player or share the award
                    between them.
                </p>
                <ol className="rk-pending" aria-label="Matches waiting for a Man of the Match">
                    {pending.map((m) => (
                        <li key={m.matchId} className="rk-pending__row">
                            <span className="rk-pending__what">
                                <b>{pendingTitle(m)}</b>
                                <small>
                                    {[formatMatchDate(m.matchDate), m.tournamentName, `${m.tiedPlayers} players level`]
                                        .filter(Boolean)
                                        .join(" · ")}
                                </small>
                            </span>
                            <Button
                                size="small"
                                type="primary"
                                onClick={() => {
                                    setOpen(false);
                                    onOpen(m.matchId);
                                }}
                                aria-label={`Pick the Man of the Match of ${pendingTitle(m)}`}
                            >
                                Pick
                            </Button>
                        </li>
                    ))}
                </ol>
            </Modal>
        </>
    );
}
