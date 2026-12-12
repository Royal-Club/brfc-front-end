import React, { ReactNode, useId } from "react";
import { IPointBreakdownLine } from "../../state/features/points/pointsTypes";
import { BallIcon, CardsIcon, GloveIcon, ScoreboardIcon, TrophyIcon } from "./SportIcons";
import { perMatch, percentOfMatches, playerRecordOf } from "./pointsUtils";

interface BoardStat {
    label: string;
    value: number;
    /** A rate under the number: per match, or a share of the matches. */
    note?: string;
    /** A mark before the label, such as the colour of a card. */
    mark?: ReactNode;
}

/** One group of numbers under its title, its colour on a lit strip along the top. */
function Group({ title, icon, tone, badge, children }: { title: string; icon: ReactNode; tone: string; badge?: ReactNode; children: ReactNode }) {
    const titleId = useId();
    return (
        <div className="rk-board__group" role="group" aria-labelledby={titleId} style={{ ["--tone" as string]: tone }}>
            <h3 className="rk-board__head">
                {icon}
                <span id={titleId}>{title}</span>
                {badge}
            </h3>
            {children}
        </div>
    );
}

function Stats({ stats }: { stats: BoardStat[] }) {
    return (
        <dl className="rk-board__stats">
            {stats.map((s) => (
                <div key={s.label} className={`rk-board__stat${s.value === 0 ? " is-zero" : ""}`}>
                    <dt>
                        {s.mark}
                        {s.label}
                    </dt>
                    <dd className="rk-board__num">{s.value}</dd>
                    {s.note && <dd className="rk-board__note">{s.note}</dd>}
                </div>
            ))}
        </dl>
    );
}

/**
 * A player's record as a match-day stat board: played, won, drawn and lost with the points a match,
 * then attack, defence and discipline, each number with its rate where one tells something.
 */
export default function PlayerStatBoard({ lines, points }: { lines: IPointBreakdownLine[]; points: number }) {
    const r = playerRecordOf(lines);
    const record = [
        { key: "won", label: "won", value: r.wins },
        { key: "drawn", label: "drawn", value: r.draws },
        { key: "lost", label: "lost", value: r.losses },
    ];
    const cleanRecord = r.matches > 0 && r.yellowCards + r.redCards + r.ownGoals === 0;
    const titleId = useId();
    return (
        <section className="rk-panel rk-board" aria-labelledby={titleId}>
            <h2 id={titleId} className="rk-sr">
                All-time record
            </h2>

            <Group title="Record" icon={<ScoreboardIcon />} tone="#3D8BFF">
                <div className="rk-board__record">
                    <div className="rk-board__played">
                        <b>{r.matches}</b>
                        <small>played</small>
                    </div>
                    <div className="rk-board__wdl">
                        {r.matches > 0 && (
                            <div className="rk-wdl" role="img" aria-label={record.map((x) => `${x.value} ${x.label}`).join(", ")}>
                                {record
                                    .filter((x) => x.value > 0)
                                    .map((x) => (
                                        <span key={x.key} className={`rk-wdl__${x.key}`} style={{ flex: x.value }} />
                                    ))}
                            </div>
                        )}
                        <ul className="rk-wdl__legend" aria-hidden={r.matches > 0}>
                            {record.map((x) => (
                                <li key={x.key}>
                                    <i className={`rk-wdl__${x.key}`} />
                                    <b>{x.value}</b> {x.label}
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
                <p className="rk-board__foot">
                    <span>
                        <b>{percentOfMatches(r.wins, r.matches)}%</b> won
                    </span>
                    <span>
                        <b>{perMatch(points, r.matches, 1)}</b> pts a match
                    </span>
                    <span className="rk-board__motm">
                        <TrophyIcon />
                        <b>{r.motm}</b> Man of the Match
                    </span>
                </p>
            </Group>

            <Group title="Attack" icon={<BallIcon />} tone="#2BD47A">
                <Stats
                    stats={[
                        { label: "Goals", value: r.goals, note: `${perMatch(r.goals, r.matches)} a match` },
                        { label: "Assists", value: r.assists, note: `${perMatch(r.assists, r.matches)} a match` },
                        { label: "Hat-tricks", value: r.hatTricks },
                    ]}
                />
            </Group>

            <Group title="Defence" icon={<GloveIcon />} tone="#22C3E6">
                <Stats
                    stats={[
                        { label: "Clean sheets", value: r.cleanSheets, note: `${percentOfMatches(r.cleanSheets, r.matches)}% of matches` },
                        { label: "Pen saves", value: r.penaltySaves },
                    ]}
                />
            </Group>

            <Group
                title="Discipline"
                icon={<CardsIcon />}
                tone="#F2A23A"
                badge={cleanRecord ? <span className="rk-board__badge">Clean record</span> : undefined}
            >
                <Stats
                    stats={[
                        { label: "Yellow", value: r.yellowCards, mark: <i className="rk-card rk-card--yellow" aria-hidden /> },
                        { label: "Red", value: r.redCards, mark: <i className="rk-card rk-card--red" aria-hidden /> },
                        { label: "Own goals", value: r.ownGoals },
                    ]}
                />
            </Group>
        </section>
    );
}
