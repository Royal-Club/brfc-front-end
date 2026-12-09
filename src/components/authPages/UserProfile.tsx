import React, { useMemo, useState } from "react";
import { Button, Skeleton, Tooltip, Upload, message } from "antd";
import { CameraOutlined, EditOutlined, LoadingOutlined, LockOutlined } from "@ant-design/icons";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate, useParams } from "react-router-dom";
import dayjs from "dayjs";
import { selectLoginInfo, setImage } from "../../state/slices/loginInfoSlice";
import { useGetUserProfileQuery, useUpdatePlayerPhotoMutation } from "../../state/features/auth/authSlice";
import { useGetMyGoalkeepingHistoryQuery, usePresignPlayerPhotoUploadMutation } from "../../state/features/player/playerSlice";
import { useGetPlayerMatchHistoryQuery, useGetPlayerStatisticsQuery } from "../../state/features/statistics/statisticsSlice";
import { IPlayerMatchHistory } from "../../state/features/statistics/statisticsTypes";
import { useGetPlayerPaymentsQuery } from "../../state/features/account/playerPaymentsSlice";
import { toAbsolutePlayerPhotoUrl, validatePlayerPhoto, compressPlayerPhoto, photoChangeHint } from "../../utils/playerPhotoUtils";
import { PositionGroup, positionCode, positionGroup, positionLabel } from "../../utils/playerStatsUtils";
import { MatchDateParts, formatMatchDate, getMatchDateParts, serverTime } from "../../utils/matchTime";
import { fmtMoney } from "../../utils/acFormat";
import { authorizedFetch } from "../../state/api/authorizedFetch";
import { normalizeErrorMessage } from "../../utils/normalizeErrorMessage";
import PlayerAvatar from "../Util/PlayerAvatar";
import SettingsModal, { SettingsTab } from "../CommonAtoms/SettingsModal";
import { RolePill, byRank } from "../Admin/roleMeta";
import glovesImage from "../../assets/red-gloves.png";
import PositionPitch from "./PositionPitch";
import {
    CareerStat,
    MIN_APPS_TO_RANK_RATES,
    currentRun,
    highlightsOf,
    ordinal,
    rateRank,
    runLabel,
    totalRank,
} from "./profileInsights";
import "./UserProfile.css";

type PanelTab = "matches" | "competitions" | "payments" | "goalkeeping";

/** Matches listed before "Show all": three weekly sessions' worth. */
const MATCHES_SHOWN = 12;

const RESULT_LETTER: Record<IPlayerMatchHistory["result"], string> = { WIN: "W", DRAW: "D", LOSS: "L" };
const RESULT_WORD: Record<IPlayerMatchHistory["result"], string> = { WIN: "Won", DRAW: "Drawn", LOSS: "Lost" };

const plural = (count: number, word: string, many = `${word}s`) => `${count} ${count === 1 ? word : many}`;
const matchCount = (count: number) => plural(count, "match", "matches");

interface FixtureSide {
    name: string;
    score: number;
    mine: boolean;
}

/** The match the way the fixture list shows it, home side first, with the player's side marked. */
const fixtureSides = (match: IPlayerMatchHistory): [FixtureSide, FixtureSide] => {
    const mine = { name: match.teamName || "Their team", score: match.teamScore, mine: true };
    const other = { name: match.opponentTeamName || "—", score: match.opponentScore, mine: false };
    // A server that doesn't say which side was home gets the player's side first, as before.
    return match.home === false ? [other, mine] : [mine, other];
};

const fixtureLine = (match: IPlayerMatchHistory) => {
    const [home, away] = fixtureSides(match);
    return `${home.name} ${home.score}–${away.score} ${away.name}`;
};

interface Tally {
    w: number;
    d: number;
    l: number;
    goals: number;
    assists: number;
}

const tally = (list: IPlayerMatchHistory[]): Tally =>
    list.reduce<Tally>(
        (acc, match) => {
            if (match.result === "WIN") acc.w += 1;
            else if (match.result === "DRAW") acc.d += 1;
            else acc.l += 1;
            acc.goals += match.goalsScored ?? 0;
            acc.assists += match.assists ?? 0;
            return acc;
        },
        { w: 0, d: 0, l: 0, goals: 0, assists: 0 }
    );

/** A run of matches in one competition: a weekly session, or a cup's matches. */
interface LogGroup {
    key: string;
    name: string;
    matches: IPlayerMatchHistory[];
}

/** Consecutive matches of the same competition, kept in the order given (newest first). */
const groupByCompetition = (list: IPlayerMatchHistory[]): LogGroup[] =>
    list.reduce<LogGroup[]>((groups, match) => {
        const name = match.tournamentName?.trim() || "Other matches";
        const last = groups[groups.length - 1];
        if (last && last.name === name) last.matches.push(match);
        else groups.push({ key: `${name}-${match.matchId}`, name, matches: [match] });
        return groups;
    }, []);

const sameDay = (a: MatchDateParts, b: MatchDateParts) => a.day === b.day && a.month === b.month && a.year === b.year;

/** "Tue 08 Dec 2026" for one day; "23–24 Jun 2026" or "28 Nov – 05 Dec 2026" when the matches span days. */
const spanLabel = (newest?: string, oldest?: string) => {
    const last = getMatchDateParts(newest);
    const first = getMatchDateParts(oldest);
    if (!last || !first) return "";
    if (sameDay(first, last)) return `${last.weekday} ${last.day} ${last.month} ${last.year}`;
    if (first.year !== last.year) return `${first.day} ${first.month} ${first.year} – ${last.day} ${last.month} ${last.year}`;
    if (first.month !== last.month) return `${first.day} ${first.month} – ${last.day} ${last.month} ${last.year}`;
    return `${first.day}–${last.day} ${last.month} ${last.year}`;
};

/** What the player is called by their line, over the name. */
const GROUP_NAME: Record<PositionGroup, string> = {
    GK: "Goalkeeper",
    DEF: "Defender",
    MID: "Midfielder",
    FWD: "Forward",
};

/** Empty strings, whitespace and placeholder dashes are no data. */
const hasText = (value?: string | null): value is string => {
    const trimmed = value?.trim();
    return !!trimmed && trimmed !== "—" && trimmed !== "-";
};

const initials = (name?: string) =>
    (name ?? "")
        .split(" ")
        .map(part => part[0])
        .join("")
        .toUpperCase()
        .substring(0, 2);

/** "28 Nov 2026" on the club clock. */
const dayLabel = (raw?: string | null) => {
    const parts = getMatchDateParts(raw);
    return parts ? `${parts.day} ${parts.month} ${parts.year}` : "—";
};

/** Two decimals, the way per-match rates are usually printed: 0.45. */
const perMatch = (total: number | undefined, matches: number | undefined) =>
    total === undefined || !matches ? "—" : (total / matches).toFixed(2);

/** An RTK Query failure, which the API layer has already reported. */
const isApiError = (error: unknown) => typeof error === "object" && error !== null && "status" in error;

interface CompetitionLine {
    name: string;
    apps: number;
    w: number;
    d: number;
    l: number;
    goals: number;
    assists: number;
}

export default function UserProfile() {
    const loginInfo = useSelector(selectLoginInfo);
    const dispatch = useDispatch();
    const navigate = useNavigate();
    const [messageApi, messageContext] = message.useMessage();

    // At /players/:id this is that player, read-only; at /profile it is your own, with editing.
    const { id: routeId } = useParams();
    const ownId = Number(loginInfo?.userId);
    const viewingId = routeId ? Number(routeId) : ownId;
    const isOwn = !routeId || viewingId === ownId;
    const profileQueryId = routeId ?? loginInfo?.userId;
    const isAdmin = (loginInfo?.roles || []).some(role => role === "ADMIN" || role === "SUPERADMIN");

    const { data: profileData, isLoading, isError, refetch } = useGetUserProfileQuery(
        { id: profileQueryId },
        { skip: !profileQueryId }
    );
    const profile = profileData?.content;

    // Every player's totals come in one list; this page wants one row of it.
    const { data: statsData } = useGetPlayerStatisticsQuery({ limit: 300 });
    const stats = useMemo(
        () => statsData?.content?.find(row => row.playerId === viewingId)?.statistics,
        [statsData, viewingId]
    );

    const { data: historyData, isLoading: isLoadingHistory } = useGetPlayerMatchHistoryQuery(
        { playerId: viewingId },
        { skip: !viewingId }
    );

    // The server lets players read only their own payments, and admins anyone's.
    const canViewPayments = isOwn || isAdmin;
    const { data: paymentsData, isLoading: isLoadingPayments } = useGetPlayerPaymentsQuery(
        { playerId: viewingId },
        { skip: !viewingId || !canViewPayments }
    );

    // Only your own goalkeeping history is readable, so other profiles leave it out.
    const { data: goalkeepingData, isLoading: isLoadingGoalkeeping } = useGetMyGoalkeepingHistoryQuery(undefined, {
        skip: !isOwn,
    });

    const [presignPlayerPhoto] = usePresignPlayerPhotoUploadMutation();
    const [updatePlayerPhoto] = useUpdatePlayerPhotoMutation();
    const [photoUploading, setPhotoUploading] = useState(false);
    const [tab, setTab] = useState<PanelTab>("matches");
    const [showAllMatches, setShowAllMatches] = useState(false);
    const [settingsTab, setSettingsTab] = useState<SettingsTab | null>(null);

    const name = profile?.name || (isOwn ? loginInfo.username : "");
    const avatarSrc = toAbsolutePlayerPhotoUrl(profile?.photoUrl) || (isOwn ? loginInfo.image : undefined) || undefined;

    // ─── Photo ────────────────────────────────────────────────────────────────
    // Enforced by the server when the upload is signed; mirrored here to disable the button and say why.
    const photoChangeAvailableAt =
        profile?.photoChangeAvailableAt && new Date(profile.photoChangeAvailableAt).getTime() > Date.now()
            ? profile.photoChangeAvailableAt
            : null;

    const handleUploadPhoto = async (file: File): Promise<false> => {
        if (photoChangeAvailableAt) {
            messageApi.warning(photoChangeHint(photoChangeAvailableAt));
            return false;
        }
        const error = validatePlayerPhoto(file);
        if (error) {
            messageApi.error(error);
            return false;
        }
        setPhotoUploading(true);
        try {
            const compressed = await compressPlayerPhoto(file);
            const contentType = file.type === "image/png" ? "image/png" : "image/jpeg";
            const fileName = file.name.replace(/\.[^.]+$/, contentType === "image/png" ? ".png" : ".jpg");
            const { content } = await presignPlayerPhoto({ fileName, contentType }).unwrap();
            const upload = await authorizedFetch(content.uploadUrl, {
                method: "PUT",
                headers: { "Content-Type": contentType },
                body: compressed,
            });
            if (!upload.ok) throw new Error("The photo didn't upload. Try again.");
            const updated = await updatePlayerPhoto({ id: ownId, photoKey: content.key }).unwrap();
            const newUrl = toAbsolutePlayerPhotoUrl(updated.content?.photoUrl);
            if (newUrl) dispatch(setImage(newUrl));
            messageApi.success("Photo updated.");
            refetch();
        } catch (err) {
            // Server refusals are already on screen; only the upload itself needs saying.
            if (!isApiError(err)) messageApi.error(normalizeErrorMessage(err, "Photo upload failed"));
        } finally {
            setPhotoUploading(false);
        }
        return false;
    };

    // ─── Derived lists ────────────────────────────────────────────────────────
    // Newest first, whatever order the server sends.
    const matches = useMemo(
        () => [...(historyData?.content ?? [])].sort((a, b) => serverTime(b.matchDate) - serverTime(a.matchDate)),
        [historyData]
    );
    const record = useMemo(() => tally(matches), [matches]);
    const logGroups = useMemo(() => groupByCompetition(matches), [matches]);
    const highlights = useMemo(() => highlightsOf(matches), [matches]);

    // One line per competition, the one played most recently first.
    const competitions = useMemo(() => {
        const lines = new Map<string, CompetitionLine>();
        matches.forEach(match => {
            const key = match.tournamentName?.trim() || "Other matches";
            const line = lines.get(key) ?? { name: key, apps: 0, w: 0, d: 0, l: 0, goals: 0, assists: 0 };
            line.apps += 1;
            if (match.result === "WIN") line.w += 1;
            else if (match.result === "DRAW") line.d += 1;
            else line.l += 1;
            line.goals += match.goalsScored ?? 0;
            line.assists += match.assists ?? 0;
            lines.set(key, line);
        });
        return Array.from(lines.values());
    }, [matches]);

    const payments = useMemo(
        () =>
            [...(paymentsData?.content ?? [])].sort(
                (a, b) => new Date(b.monthOfPayment).getTime() - new Date(a.monthOfPayment).getTime()
            ),
        [paymentsData]
    );
    const totalPaid = useMemo(() => payments.reduce((sum, payment) => sum + (payment.amount ?? 0), 0), [payments]);
    const goalkeeping = useMemo(() => goalkeepingData?.content ?? [], [goalkeepingData]);

    // ─── Who they are ─────────────────────────────────────────────────────────
    const position = profile?.playingPosition;
    const code = positionCode(position);
    const group = positionGroup(position);
    const groupClass = `pf-pos--${group.toLowerCase()}`;
    const roles = [...(profile?.roles ?? [])].filter(role => role.name !== "PLAYER").sort(byRank);
    const phone = hasText(profile?.mobileNo) ? profile!.mobileNo.trim() : null;
    const skype = hasText(profile?.skypeId) ? profile!.skypeId.trim() : null;
    const employeeId = hasText(profile?.employeeId) ? profile!.employeeId.trim() : null;
    const email = profile?.email || (isOwn ? loginInfo.email : "");
    const appearances = stats?.matchesPlayed;
    const statsReady = !!statsData;
    const club = statsData?.content;

    // What a player page leads with under the name, all from what the club has recorded.
    const latestTeam = matches[0]?.teamName;
    const debut = matches[matches.length - 1]?.matchDate;
    const facts = [
        latestTeam && { label: "Team", value: latestTeam, title: `Played for ${latestTeam} in their latest match` },
        debut && { label: "Debut", value: dayLabel(debut), title: `First recorded match: ${formatMatchDate(debut)}` },
    ].filter(Boolean) as Array<{ label: string; value: string; title: string }>;

    const numbers: Array<{ stat: CareerStat; label: string; tone: string }> = [
        { stat: "matchesPlayed", label: "Appearances", tone: "" },
        { stat: "goalsScored", label: "Goals", tone: "pf-num--goals" },
        { stat: "assists", label: "Assists", tone: "pf-num--assists" },
        { stat: "goalsAndAssists", label: "G+A", tone: "pf-num--ga" },
    ];

    const hero = (
        <section className={`club-hero pf-hero club-rise${code ? ` ${groupClass}` : ""}`}>
            {/* The attacking end of a pitch, faint behind the numbers. */}
            <svg className="pf-hero__pitch" viewBox="0 0 120 160" preserveAspectRatio="xMaxYMid slice" aria-hidden>
                <g fill="none" stroke="currentColor" strokeWidth={1}>
                    <line x1={119} y1={0} x2={119} y2={160} />
                    <rect x={75} y={20} width={44} height={120} />
                    <rect x={103} y={55} width={16} height={50} />
                    <path d="M75 60.5 A24 24 0 0 0 75 99.5" />
                    <circle cx={89} cy={80} r={1.4} fill="currentColor" />
                </g>
            </svg>

            <div className="pf-hero__avatar">
                <PlayerAvatar size={96} src={avatarSrc} name={name} className="pf-avatar">
                    {initials(name)}
                </PlayerAvatar>
                {code && (
                    <span className="pf-hero__code" title={positionLabel(position)}>
                        {code}
                    </span>
                )}
                {isOwn && (
                    <Upload
                        accept="image/jpeg,image/png,image/webp"
                        showUploadList={false}
                        beforeUpload={handleUploadPhoto}
                        disabled={photoUploading || !!photoChangeAvailableAt}
                    >
                        <Tooltip title={photoChangeAvailableAt ? photoChangeHint(photoChangeAvailableAt) : "Change photo"}>
                            <button
                                type="button"
                                className="pf-cam"
                                disabled={photoUploading || !!photoChangeAvailableAt}
                                aria-label="Change photo"
                            >
                                {photoUploading ? <LoadingOutlined /> : <CameraOutlined />}
                            </button>
                        </Tooltip>
                    </Upload>
                )}
            </div>

            <div className="pf-hero__id">
                {isLoading ? (
                    <Skeleton active title={{ width: 240 }} paragraph={{ rows: 2, width: [120, 260] }} />
                ) : (
                    <>
                        <div className="pf-hero__kicker-line">
                            <span className="pf-kicker">{code ? GROUP_NAME[group] : "Player"}</span>
                            {roles.map(role => (
                                <RolePill key={role.id} name={role.name} />
                            ))}
                        </div>
                        <div className="pf-hero__name-line">
                            <h1 className="pf-hero__name">{name}</h1>
                            {profile && !profile.active && <span className="pf-tag">Inactive</span>}
                        </div>
                        <dl className="pf-facts">
                            {code && (
                                <div className="pf-fact">
                                    <dt>Position</dt>
                                    <dd>
                                        <span className={`pf-position ${groupClass}`}>
                                            <b>{code}</b> {positionLabel(position)}
                                        </span>
                                    </dd>
                                </div>
                            )}
                            {facts.map(fact => (
                                <div key={fact.label} className="pf-fact">
                                    <dt>{fact.label}</dt>
                                    <dd title={fact.title}>{fact.value}</dd>
                                </div>
                            ))}
                        </dl>
                    </>
                )}
            </div>

            {(isOwn || isAdmin) && (
                <div className="pf-hero__actions">
                    {isOwn ? (
                        <>
                            <Button size="small" icon={<EditOutlined />} onClick={() => setSettingsTab("details")} disabled={!profile}>
                                Edit details
                            </Button>
                            <Button size="small" icon={<LockOutlined />} onClick={() => setSettingsTab("password")} disabled={!profile}>
                                Password
                            </Button>
                        </>
                    ) : (
                        <Button size="small" icon={<EditOutlined />} onClick={() => navigate(`/players/${viewingId}/edit`)}>
                            Edit player
                        </Button>
                    )}
                </div>
            )}

            <dl className="pf-hero__numbers" aria-label="Career totals">
                {numbers.map(number => {
                    const rank = club ? totalRank(club, viewingId, number.stat) : null;
                    return (
                        <div key={number.label} className={`pf-num ${number.tone}`}>
                            <dt className="pf-num__label">{number.label}</dt>
                            <dd className="pf-num__value">{statsReady ? stats?.[number.stat] ?? 0 : "–"}</dd>
                            {rank && (
                                <dd
                                    className={`pf-num__rank${rank.rank === 1 ? " is-top" : ""}`}
                                    title={`${ordinal(rank.rank)} of the ${rank.of} players who have played`}
                                >
                                    {rank.rank === 1 ? "Club best" : `#${rank.rank} in club`}
                                </dd>
                            )}
                        </div>
                    );
                })}
            </dl>
        </section>
    );

    // ─── Overview strip ───────────────────────────────────────────────────────
    // Form, per-match rates ranked against the club, career highlights, and who they are, side by
    // side in one short panel.
    const lastFive = matches.slice(0, 5).reverse();
    const lastFiveTally = tally(lastFive);
    const played = record.w + record.d + record.l;
    const run = currentRun(matches);

    const formBlock = (
        <div className="pf-ov">
            <h2 className="pf-ov__title">
                Form <span className="pf-ov__hint">last 5, newest on the right</span>
            </h2>
            {isLoadingHistory ? (
                <Skeleton active title={false} paragraph={{ rows: 2 }} />
            ) : played === 0 ? (
                <span className="pf-faint pf-ov__empty">No matches recorded yet.</span>
            ) : (
                <>
                    <ol className="pf-form">
                        {lastFive.map(match => (
                            <li key={match.matchId}>
                                <Link
                                    to={`/fixtures/${match.matchId}`}
                                    className="pf-form__match"
                                    title={`${dayLabel(match.matchDate)}: ${fixtureLine(match)}`}
                                >
                                    <span className={`pf-res pf-res--${match.result.toLowerCase()}`}>{RESULT_LETTER[match.result]}</span>
                                    <span className="pf-form__score">
                                        {match.teamScore}–{match.opponentScore}
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ol>
                    <div className="pf-record" aria-label={`${record.w} won, ${record.d} drawn, ${record.l} lost`}>
                        <span className="pf-record__counts">
                            <b className="pf-w">{record.w}W</b> <b className="pf-d">{record.d}D</b> <b className="pf-l">{record.l}L</b>
                        </span>
                        <span className="pf-record__bar" aria-hidden>
                            <span style={{ flex: record.w }} className="pf-record__w" />
                            <span style={{ flex: record.d }} className="pf-record__d" />
                            <span style={{ flex: record.l }} className="pf-record__l" />
                        </span>
                        <span className="pf-record__rate">{Math.round((record.w / played) * 100)}% won</span>
                    </div>
                    <ul className="pf-hls pf-form__lines">
                        {run && (
                            <li className="pf-hl">
                                <span className="pf-hl__label">Current run</span>
                                <span className={`pf-hl__value pf-run--${run.kind}`}>{runLabel(run)}</span>
                            </li>
                        )}
                        <li className="pf-hl">
                            <span className="pf-hl__label">Last {lastFive.length}</span>
                            <span className="pf-hl__value">
                                {lastFiveTally.goals || lastFiveTally.assists
                                    ? [
                                          lastFiveTally.goals > 0 && plural(lastFiveTally.goals, "goal"),
                                          lastFiveTally.assists > 0 && plural(lastFiveTally.assists, "assist"),
                                      ]
                                          .filter(Boolean)
                                          .join(", ")
                                    : "No goals or assists"}
                            </span>
                        </li>
                    </ul>
                </>
            )}
        </div>
    );

    // Each rate against everyone with enough appearances for a rate to mean something: a meter list,
    // one hue, the bar filled by the share of those players they are level with or ahead of.
    const rateRows = (
        [
            { stat: "goalsScored", label: "Goals" },
            { stat: "assists", label: "Assists" },
            { stat: "goalsAndAssists", label: "G+A" },
        ] as Array<{ stat: CareerStat; label: string }>
    ).map(row => ({ ...row, value: perMatch(stats?.[row.stat], appearances), rank: club ? rateRank(club, viewingId, row.stat) : null }));

    const perMatchBlock = (
        <div className="pf-ov">
            <h2 className="pf-ov__title">
                Per match <span className="pf-ov__hint">club rank, {MIN_APPS_TO_RANK_RATES}+ apps</span>
            </h2>
            <ul className="pf-meters">
                {rateRows.map(row => (
                    <li
                        key={row.stat}
                        className="pf-meter"
                        title={
                            row.rank
                                ? `${row.label} per match: ${row.value}, ${ordinal(row.rank.rank)} of the ${row.rank.of} players with ${MIN_APPS_TO_RANK_RATES} or more appearances`
                                : `${row.label} per match: ${row.value}. Ranked from ${MIN_APPS_TO_RANK_RATES} appearances.`
                        }
                    >
                        <span className="pf-meter__label">{row.label}</span>
                        <span className="pf-meter__value">{row.value}</span>
                        <span className="pf-meter__rank">{row.rank ? `#${row.rank.rank}` : "–"}</span>
                        <span className="pf-meter__track" aria-hidden>
                            <span className="pf-meter__fill" style={{ width: `${Math.round((row.rank?.share ?? 0) * 100)}%` }} />
                        </span>
                    </li>
                ))}
            </ul>
            <div className="pf-ov__discipline">
                <span className="pf-faint">Cards</span>
                <span title="Yellow cards">
                    <i className="pf-card-icon pf-card-icon--yellow" /> {stats?.yellowCards ?? 0}
                </span>
                <span title="Red cards">
                    <i className="pf-card-icon pf-card-icon--red" /> {stats?.redCards ?? 0}
                </span>
            </div>
        </div>
    );

    const infoRows = [
        employeeId && { label: "Employee ID", value: employeeId, title: employeeId },
        phone && {
            label: "Phone",
            value: (
                <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="pf-link">
                    {phone}
                </a>
            ),
            title: phone,
        },
        email && {
            label: "Email",
            value: (
                <a href={`mailto:${email}`} className="pf-link">
                    {email}
                </a>
            ),
            title: email,
        },
        skype && { label: "Skype", value: skype, title: skype },
    ].filter(Boolean) as Array<{ label: string; value: React.ReactNode; title: string }>;

    const infoBlock = (
        <div className="pf-ov">
            <h2 className="pf-ov__title">Player info</h2>
            <div className="pf-ov__pos">
                <PositionPitch position={position} />
                {code ? (
                    <div className={`pf-ov__pos-text ${groupClass}`}>
                        <span className="pf-ov__code">{code}</span>
                        <span className="pf-ov__pos-label">{positionLabel(position)}</span>
                    </div>
                ) : (
                    <span className="pf-faint pf-ov__empty">No position set</span>
                )}
            </div>
            {isLoading ? (
                <Skeleton active title={false} paragraph={{ rows: 3 }} />
            ) : infoRows.length === 0 ? (
                <span className="pf-faint pf-ov__empty">No contact details.</span>
            ) : (
                <dl className="pf-info">
                    {infoRows.map(row => (
                        <div key={row.label} className="pf-info__row">
                            <dt>{row.label}</dt>
                            <dd title={row.title}>{row.value}</dd>
                        </div>
                    ))}
                </dl>
            )}
        </div>
    );

    // Records from the match log: the numbers a player page puts beside the totals.
    const contribution = (match: IPlayerMatchHistory) =>
        [match.goalsScored > 0 && plural(match.goalsScored, "goal"), match.assists > 0 && plural(match.assists, "assist")]
            .filter(Boolean)
            .join(", ");
    const multiGoal = [
        highlights.hatTricks > 0 && plural(highlights.hatTricks, "hat-trick"),
        highlights.braces > 0 && plural(highlights.braces, "brace"),
    ].filter(Boolean);
    const highlightRows = [
        highlights.bestMatch && {
            label: "Best match",
            value: contribution(highlights.bestMatch),
            sub: `${fixtureLine(highlights.bestMatch)} · ${dayLabel(highlights.bestMatch.matchDate)}`,
            to: `/fixtures/${highlights.bestMatch.matchId}`,
        },
        highlights.biggestWin && {
            label: "Biggest win",
            value: `${highlights.biggestWin.teamScore}–${highlights.biggestWin.opponentScore}`,
            sub: `vs ${highlights.biggestWin.opponentTeamName || "—"} · ${dayLabel(highlights.biggestWin.matchDate)}`,
            to: `/fixtures/${highlights.biggestWin.matchId}`,
        },
        highlights.unbeaten && {
            label: "Unbeaten run",
            value: matchCount(highlights.unbeaten.length),
            sub: spanLabel(highlights.unbeaten.last.matchDate, highlights.unbeaten.first.matchDate),
        },
        played > 0 && {
            label: "Scored in",
            value: `${highlights.scoredIn} of ${matchCount(played)}`,
            sub: multiGoal.length > 0 ? multiGoal.join(" · ") : `${Math.round((highlights.scoredIn / played) * 100)}% of their matches`,
        },
    ].filter(Boolean) as Array<{ label: string; value: string; sub: string; to?: string }>;

    const highlightsBlock = (
        <div className="pf-ov">
            <h2 className="pf-ov__title">Highlights</h2>
            {isLoadingHistory ? (
                <Skeleton active title={false} paragraph={{ rows: 3 }} />
            ) : highlightRows.length === 0 ? (
                <span className="pf-faint pf-ov__empty">Records show here once they have played.</span>
            ) : (
                <ul className="pf-hls">
                    {highlightRows.map(row => (
                        <li key={row.label} className="pf-hl">
                            <span className="pf-hl__label">{row.label}</span>
                            {row.to ? (
                                <Link to={row.to} className="pf-hl__value">
                                    {row.value}
                                </Link>
                            ) : (
                                <span className="pf-hl__value">{row.value}</span>
                            )}
                            <span className="pf-hl__sub" title={row.sub}>
                                {row.sub}
                            </span>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );

    // ─── Tables ───────────────────────────────────────────────────────────────
    const tabs: Array<{ key: PanelTab; label: string; count?: number }> = [
        { key: "matches", label: "Match log", count: isLoadingHistory ? undefined : matches.length },
        { key: "competitions", label: "Competitions", count: isLoadingHistory ? undefined : competitions.length },
        ...(canViewPayments
            ? [{ key: "payments" as const, label: "Payments", count: isLoadingPayments ? undefined : payments.length }]
            : []),
        ...(isOwn
            ? [{ key: "goalkeeping" as const, label: "Goalkeeping", count: isLoadingGoalkeeping ? undefined : goalkeeping.length }]
            : []),
    ];

    const skeletonRows = (
        <div className="pf-table">
            {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="pf-tr pf-tr--skeleton">
                    <Skeleton active title={{ width: "40%" }} paragraph={false} />
                </div>
            ))}
        </div>
    );

    const empty = (text: string) => <div className="pf-empty">{text}</div>;

    // Appearances count every completed match their team played; the log has only the matches with a
    // recorded line-up, so the two can differ. Say so rather than leave the numbers disagreeing.
    const logNote =
        appearances !== undefined && appearances !== matches.length
            ? `${appearances} appearances in all. The log lists the ${matches.length} with match details recorded.`
            : null;

    // Grouped by competition, so a weekly session reads as one block with its record on the header line.
    // The cut for "Show all" falls between rows; a group's header still counts all of its matches.
    let rowsLeft = showAllMatches ? Infinity : MATCHES_SHOWN;
    const shownGroups = logGroups
        .map(group => {
            const rows = group.matches.slice(0, Math.max(0, rowsLeft));
            rowsLeft -= rows.length;
            return { ...group, rows };
        })
        .filter(group => group.rows.length > 0);

    const logRow = (match: IPlayerMatchHistory, oneDay: boolean) => {
        const [home, away] = fixtureSides(match);
        const when = getMatchDateParts(match.matchDate);
        const tone = match.result.toLowerCase();
        // Within one day the date is already on the header, so the row names the match instead.
        const lead = oneDay
            ? match.matchOrder
                ? `Match ${match.matchOrder}`
                : when?.time ?? "—"
            : when
              ? `${when.day} ${when.month}`
              : "—";
        const time = oneDay && !match.matchOrder ? null : when?.time;
        const cards = [
            match.yellowCards > 0 && { tone: "yellow", count: match.yellowCards },
            match.redCards > 0 && { tone: "red", count: match.redCards },
        ].filter(Boolean) as Array<{ tone: string; count: number }>;

        return (
            <li key={match.matchId} className="pf-log__row">
                {/* Stretched over the row, so anywhere on it opens the match. */}
                <Link
                    to={`/fixtures/${match.matchId}`}
                    className="pf-row-link pf-log__when"
                    title={`${formatMatchDate(match.matchDate)}: ${fixtureLine(match)}`}
                >
                    {lead}
                    {time && <span className="pf-log__time">{time}</span>}
                </Link>
                <span className={`pf-res pf-res--${tone}`} title={RESULT_WORD[match.result]}>
                    {RESULT_LETTER[match.result]}
                </span>
                <span className="pf-log__fixture">
                    <span className={`pf-log__team pf-log__team--home${home.mine ? " is-mine" : ""}`} title={home.name}>
                        {home.name}
                    </span>
                    <span className={`pf-score pf-score--${tone}`}>
                        {home.score}–{away.score}
                    </span>
                    <span className={`pf-log__team${away.mine ? " is-mine" : ""}`} title={away.name}>
                        {away.name}
                    </span>
                </span>
                <span className="pf-log__did">
                    {match.goalsScored > 0 && (
                        <span className="pf-did pf-num--goals" title={plural(match.goalsScored, "goal")}>
                            {match.goalsScored}
                            <small>G</small>
                        </span>
                    )}
                    {match.assists > 0 && (
                        <span className="pf-did pf-num--assists" title={plural(match.assists, "assist")}>
                            {match.assists}
                            <small>A</small>
                        </span>
                    )}
                    {cards.map(card => (
                        <i
                            key={card.tone}
                            className={`pf-card-icon pf-card-icon--${card.tone}`}
                            title={plural(card.count, `${card.tone} card`)}
                        />
                    ))}
                </span>
            </li>
        );
    };

    const matchesTable = isLoadingHistory
        ? skeletonRows
        : matches.length === 0
          ? empty(isOwn ? "No matches yet. Your results show here after your first matchday." : "No matches yet.")
          : (
                <>
                    <div className="pf-log" aria-label="Match log">
                        {shownGroups.map(group => {
                            const newest = group.matches[0];
                            const oldest = group.matches[group.matches.length - 1];
                            const first = getMatchDateParts(oldest.matchDate);
                            const last = getMatchDateParts(newest.matchDate);
                            const oneDay = !!first && !!last && sameDay(first, last);
                            const teams = Array.from(new Set(group.matches.map(match => match.teamName).filter(Boolean))).join(", ");
                            const sum = tally(group.matches);
                            return (
                                <section key={group.key} className="pf-log__group" aria-label={group.name}>
                                    <header className="pf-log__head">
                                        <h3 className="pf-log__name" title={group.name}>
                                            {group.name}
                                        </h3>
                                        <span className="pf-log__meta">
                                            {spanLabel(newest.matchDate, oldest.matchDate)}
                                            {teams && (
                                                <>
                                                    {" · for "}
                                                    <b>{teams}</b>
                                                </>
                                            )}
                                        </span>
                                        <span
                                            className="pf-log__sum"
                                            aria-label={`${matchCount(group.matches.length)}: ${sum.w} won, ${sum.d} drawn, ${sum.l} lost`}
                                        >
                                            <span className="pf-faint">{matchCount(group.matches.length)}</span>
                                            <span>
                                                <b className="pf-w">{sum.w}W</b> <b className="pf-d">{sum.d}D</b> <b className="pf-l">{sum.l}L</b>
                                            </span>
                                            {sum.goals > 0 && <span className="pf-did pf-num--goals">{sum.goals}<small>G</small></span>}
                                            {sum.assists > 0 && <span className="pf-did pf-num--assists">{sum.assists}<small>A</small></span>}
                                        </span>
                                    </header>
                                    <ol className="pf-log__rows">{group.rows.map(match => logRow(match, oneDay))}</ol>
                                </section>
                            );
                        })}
                    </div>
                    {(matches.length > MATCHES_SHOWN || logNote) && (
                        <div className="pf-tfoot">
                            <span className="pf-tfoot__note">{logNote}</span>
                            {matches.length > MATCHES_SHOWN && (
                                <button type="button" className="pf-more__btn" onClick={() => setShowAllMatches(value => !value)}>
                                    {showAllMatches ? `Show the last ${MATCHES_SHOWN}` : `Show all ${matches.length}`}
                                </button>
                            )}
                        </div>
                    )}
                </>
            );

    const competitionsTable = isLoadingHistory
        ? skeletonRows
        : competitions.length === 0
          ? empty("No competitions yet.")
          : (
                <div className="pf-table" role="table" aria-label="Competitions">
                    <div className="pf-tr pf-thead pf-comp" role="row">
                        <span role="columnheader">Competition</span>
                        <span role="columnheader" className="pf-c" title="Appearances">Apps</span>
                        <span role="columnheader" className="pf-c" title="Won">W</span>
                        <span role="columnheader" className="pf-c" title="Drawn">D</span>
                        <span role="columnheader" className="pf-c" title="Lost">L</span>
                        <span role="columnheader" className="pf-c" title="Goals">G</span>
                        <span role="columnheader" className="pf-c" title="Assists">A</span>
                    </div>
                    {competitions.map(line => (
                        <div key={line.name} className="pf-tr pf-comp" role="row">
                            <span role="cell" className="pf-comp__name" title={line.name}>
                                {line.name}
                            </span>
                            <span role="cell" className="pf-c pf-strong">{line.apps}</span>
                            <span role="cell" className="pf-c pf-w">{line.w}</span>
                            <span role="cell" className="pf-c pf-d">{line.d}</span>
                            <span role="cell" className="pf-c pf-l">{line.l}</span>
                            <span role="cell" className={`pf-c${line.goals ? " pf-hit pf-num--goals" : " pf-zero"}`}>{line.goals}</span>
                            <span role="cell" className={`pf-c${line.assists ? " pf-hit pf-num--assists" : " pf-zero"}`}>{line.assists}</span>
                        </div>
                    ))}
                </div>
            );

    const paymentsTable = isLoadingPayments
        ? skeletonRows
        : payments.length === 0
          ? empty("No payments recorded yet.")
          : (
                <>
                    <div className="pf-table" role="table" aria-label="Payments">
                        <div className="pf-tr pf-thead pf-pay" role="row">
                            <span role="columnheader">Month</span>
                            <span role="columnheader" className="pf-pay__when">Paid on</span>
                            <span role="columnheader" className="pf-pay__ref">Reference</span>
                            <span role="columnheader" className="pf-r">Amount</span>
                        </div>
                        {payments.map(payment => (
                            <div key={payment.collectionId} className="pf-tr pf-pay" role="row">
                                <span role="cell" className="pf-pay__month">
                                    <span className="pf-strong">{dayjs(payment.monthOfPayment).format("MMMM YYYY")}</span>
                                    {payment.description && <span className="pf-pay__desc">{payment.description}</span>}
                                </span>
                                <span role="cell" className="pf-pay__when">
                                    {dayLabel(payment.date)}
                                </span>
                                <span role="cell" className="pf-pay__ref">
                                    {payment.transactionId || "—"}
                                </span>
                                <span role="cell" className="pf-r pf-pay__amount">
                                    ৳ {fmtMoney(payment.amount)}
                                </span>
                            </div>
                        ))}
                    </div>
                    <div className="pf-tfoot">
                        <span className="pf-tfoot__note">
                            {payments.length} {payments.length === 1 ? "payment" : "payments"}
                        </span>
                        <span className="pf-tfoot__total">
                            <small>Total</small> ৳ {fmtMoney(totalPaid)}
                        </span>
                    </div>
                </>
            );

    const goalkeepingTable = isLoadingGoalkeeping
        ? skeletonRows
        : goalkeeping.length === 0
          ? empty("You haven't kept goal yet. Turns in goal show here once you have.")
          : (
                <>
                    <div className="pf-table" role="table" aria-label="Turns in goal">
                        <div className="pf-tr pf-thead pf-gk" role="row">
                            <span role="columnheader">#</span>
                            <span role="columnheader">Round</span>
                            <span role="columnheader" className="pf-r">Date</span>
                        </div>
                        {goalkeeping.map((turn, index) => (
                            <div key={`${turn.roundNumber}-${turn.playedDate}`} className="pf-tr pf-gk" role="row">
                                <span role="cell" className="pf-faint">{goalkeeping.length - index}</span>
                                <span role="cell" className="pf-strong">Round {turn.roundNumber}</span>
                                <span role="cell" className="pf-r">{dayLabel(turn.playedDate)}</span>
                            </div>
                        ))}
                    </div>
                    <div className="pf-tfoot">
                        <span className="pf-tfoot__note">
                            <img src={glovesImage} alt="" className="pf-gloves" />
                            {goalkeeping.length} {goalkeeping.length === 1 ? "turn" : "turns"} in goal
                        </span>
                    </div>
                </>
            );

    const panelBody = {
        matches: matchesTable,
        competitions: competitionsTable,
        payments: paymentsTable,
        goalkeeping: goalkeepingTable,
    }[tab];

    // ─── Page ─────────────────────────────────────────────────────────────────
    if (!isLoading && (isError || (profileQueryId && !profile))) {
        return (
            <div className="pf-page">
                <section className="pf-panel">
                    <div className="pf-empty">
                        <span>{isError ? "Couldn't load this profile." : "There's no player with that ID."}</span>
                        <div className="pf-empty__actions">
                            {isError && (
                                <button type="button" className="pf-more__btn" onClick={() => refetch()}>
                                    Try again
                                </button>
                            )}
                            <button type="button" className="pf-more__btn" onClick={() => navigate("/players")}>
                                All players
                            </button>
                        </div>
                    </div>
                </section>
            </div>
        );
    }

    return (
        <div className="pf-page">
            {messageContext}
            {hero}

            <section className="pf-overview club-rise" aria-label="Overview">
                {formBlock}
                {perMatchBlock}
                {highlightsBlock}
                {infoBlock}
            </section>

            <section className="pf-panel club-rise">
                <div className="pf-tabs" role="tablist" aria-label="Profile">
                    {tabs.map(entry => (
                        <button
                            key={entry.key}
                            type="button"
                            role="tab"
                            aria-selected={tab === entry.key}
                            className={`pf-tab${tab === entry.key ? " is-on" : ""}`}
                            onClick={() => setTab(entry.key)}
                        >
                            {entry.label}
                            {entry.count !== undefined && <span className="pf-tab__count">{entry.count}</span>}
                        </button>
                    ))}
                </div>
                {panelBody}
            </section>

            {isOwn && profile && (
                <SettingsModal
                    visible={settingsTab !== null}
                    initialTab={settingsTab ?? "details"}
                    onClose={() => setSettingsTab(null)}
                    playerData={{
                        id: profile.id,
                        name: profile.name,
                        email: profile.email,
                        employeeId: profile.employeeId,
                        fullName: profile.fullName,
                        skypeId: profile.skypeId,
                        mobileNo: profile.mobileNo,
                        playingPosition: profile.playingPosition,
                    }}
                />
            )}
        </div>
    );
}
