import React from "react";
import { IPointBreakdownLine } from "../../state/features/points/pointsTypes";
import { signed } from "./pointsUtils";

const tone = (points: number) => (points > 0 ? "pos" : points < 0 ? "neg" : "zero");

/**
 * Points rule by rule: how often each counted, what one is worth and what it made, then the total
 * and the individual part Man of the Match is decided on. Rules that made nothing are left out
 * unless {@code showAll}.
 */
export function PointBreakdown({ lines, showAll = false }: { lines: IPointBreakdownLine[]; showAll?: boolean }) {
    const shown = showAll ? lines : lines.filter((l) => l.count !== 0 || l.points !== 0);
    const total = lines.reduce((sum, l) => sum + l.points, 0);
    const individual = lines.filter((l) => l.countsForMotm).reduce((sum, l) => sum + l.points, 0);
    return (
        <table className="rk-break">
            <thead>
                <tr>
                    <th>For</th>
                    <th className="num">Count</th>
                    <th className="num">Each</th>
                    <th className="num">Points</th>
                </tr>
            </thead>
            <tbody>
                {shown.length === 0 ? (
                    <tr>
                        <td colSpan={4} className="zero">
                            No points in this period.
                        </td>
                    </tr>
                ) : (
                    shown.map((line) => (
                        <tr key={line.key}>
                            <td>
                                {line.label}
                                {line.countsForMotm && (
                                    <span className="rk-break__motm" title="Counts towards Man of the Match">
                                        MOTM
                                    </span>
                                )}
                                {line.note && <span className="rk-break__note">{line.note}</span>}
                            </td>
                            <td className="num">{line.count}</td>
                            <td className="num zero">{signed(line.unitPoints)}</td>
                            <td className={`num ${tone(line.points)}`}>{signed(line.points)}</td>
                        </tr>
                    ))
                )}
            </tbody>
            <tfoot>
                <tr>
                    <td colSpan={3}>
                        Total
                        <span className="rk-break__note">Individual points, the Man of the Match basis: {individual}</span>
                    </td>
                    <td className="num rk-gold">{total}</td>
                </tr>
            </tfoot>
        </table>
    );
}
