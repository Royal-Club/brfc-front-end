import React from "react";
import { Modal, Spin } from "antd";
import { useGetPointRulesQuery } from "../../state/features/points/pointsSlice";
import { signed } from "./pointsUtils";

interface Props {
    open: boolean;
    onClose: () => void;
}

/** The official point structure as the server applies it, and how ties are broken. */
export default function PointRulesModal({ open, onClose }: Props) {
    const { data: rules, isLoading } = useGetPointRulesQuery(undefined, { skip: !open });
    return (
        <Modal open={open} onCancel={onClose} footer={null} title="How points work" width={560}>
            {isLoading ? (
                <div style={{ textAlign: "center", padding: 24 }}>
                    <Spin />
                </div>
            ) : (
                <table className="rk-break" style={{ marginTop: 4 }}>
                    <thead>
                        <tr>
                            <th>For</th>
                            <th className="num">Points</th>
                        </tr>
                    </thead>
                    <tbody>
                        {(rules ?? []).map((rule) => (
                            <tr key={rule.key}>
                                <td>
                                    {rule.label}
                                    {rule.countsForMotm && (
                                        <span className="rk-break__motm" title="Counts towards Man of the Match">
                                            MOTM
                                        </span>
                                    )}
                                </td>
                                <td className={`num ${rule.points > 0 ? "pos" : "neg"}`}>{signed(rule.points)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}

            <h4 style={{ margin: "16px 0 4px" }}>Man of the Match</h4>
            <p style={{ margin: 0 }}>
                Decided on individual points only, the rules marked MOTM. Level players are separated by most goals, then
                most assists, then a hat-trick, then most penalty saves. If they are still level, the match scorer picks.
                The winner earns +2.
            </p>

            <h4 style={{ margin: "16px 0 4px" }}>Player of the Month</h4>
            <p style={{ margin: 0 }}>
                The three highest scorers of a calendar month on club time (Dhaka), counted by match date. Level players are
                separated by goals, assists, Man of the Match awards, hat-tricks, penalty saves, then fewest cards; if they are
                still level, an admin decides. Monthly awards never change all-time points.
            </p>

            <h4 style={{ margin: "16px 0 4px" }}>Player of the Day and of the Week</h4>
            <p style={{ margin: 0 }}>
                The most points across a match day's completed matches, and across a week's (Monday to Sunday). A session that
                runs past midnight counts as one match day. Level players are separated as for Player of the Month; if they are
                still level, they share it. A day is decided once its last match is played, a week once it is over. Neither
                adds points; both earn a badge on the player's profile.
            </p>

            <h4 style={{ margin: "16px 0 4px" }}>Good to know</h4>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
                <li>Everyone on a team's match roster earns participation, result and clean-sheet points.</li>
                <li>A clean sheet is a match the team finished without conceding.</li>
                <li>A penalty shoot-out counts as a draw.</li>
                <li>A red card costs 3 in all; a yellow in the same match is not charged on top.</li>
                <li>A hat-trick bonus is paid once a match, however many goals past three.</li>
            </ul>
        </Modal>
    );
}
