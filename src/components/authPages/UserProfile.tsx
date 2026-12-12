import React, { useMemo, useState } from "react";
import { Skeleton, Tooltip, Upload, message } from "antd";
import {
    AimOutlined,
    CameraOutlined,
    CopyOutlined,
    EditOutlined,
    FireOutlined,
    IdcardOutlined,
    LoadingOutlined,
    LockOutlined,
    MailOutlined,
    PhoneOutlined,
    RightOutlined,
    RiseOutlined,
    SafetyCertificateOutlined,
    TeamOutlined,
    TrophyOutlined,
} from "@ant-design/icons";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate, useParams } from "react-router-dom";
import dayjs from "dayjs";
import { selectLoginInfo, setImage } from "../../state/slices/loginInfoSlice";
import { useGetUserProfileQuery, useUpdatePlayerPhotoMutation } from "../../state/features/auth/authSlice";
import { useGetMyGoalkeepingHistoryQuery, usePresignPlayerPhotoUploadMutation } from "../../state/features/player/playerSlice";
import { useGetPlayerMatchHistoryQuery, useGetPlayerStatisticsQuery } from "../../state/features/statistics/statisticsSlice";
import { IPlayerMatchHistory } from "../../state/features/statistics/statisticsTypes";
import { useGetPlayerPaymentsQuery } from "../../state/features/account/playerPaymentsSlice";
import { useGetPlayerAttendanceQuery } from "../../state/features/attendance/attendanceSlice";
import { toAbsolutePlayerPhotoUrl, validatePlayerPhoto, compressPlayerPhoto, photoChangeHint } from "../../utils/playerPhotoUtils";
import { PositionGroup, positionCode, positionGroup, positionLabel } from "../../utils/playerStatsUtils";
import { MatchDateParts, formatMatchDate, getMatchDateParts, serverTime } from "../../utils/matchTime";
import { fmtMoney } from "../../utils/acFormat";
import { authorizedFetch } from "../../state/api/authorizedFetch";
import { normalizeErrorMessage } from "../../utils/normalizeErrorMessage";
import PlayerAvatar from "../Util/PlayerAvatar";
import SettingsModal, { SettingsTab } from "../CommonAtoms/SettingsModal";
import { RolePill, byRank } from "../Admin/roleMeta";
import TrophyCabinet from "../Awards/TrophyCabinet";
import glovesImage from "../../assets/red-gloves.png";
import PositionPitch from "./PositionPitch";
import {
    ALL_MATCHES,
    CareerStat,
    CompetitionKind,
    LogFilter,
    MIN_APPS_TO_RANK_RATES,
    competitionsOf,
    currentRun,
    filterMatches,
    goalParticipation,
    highlightsOf,
    isWeeklySession,
    ordinal,
    performanceOf,
    rateRank,
    runLabel,
    seasonsIn,
    totalRank,
} from "./profileInsights";
import "./UserProfile.css";

type PanelTab = "matches" | "performance" | "payments" | "goalkeeping";

/** Matches listed before "Show all": three weekly sessions' worth. */
const MATCHES_SHOWN = 12;

/** Competitions listed under the performance summary before "Show all". */
const COMPETITIONS_SHOWN = 8;

/** Payments and turns in goal listed at first, and how many more each "Show more" adds. */
const LIST_STEP = 10;

const KINDS: Array<{ key: CompetitionKind; label: string; title: string }> = [
    { key: "all", label: "All", title: "All competitions" },
    { key: "weekly", label: "Weekly", title: "Weekly sessions" },
    { key: "tournament", label: "Tournaments", title: "Tournaments" },
];

const percent = (part: number, whole: number) => (whole === 0 ? 0 : Math.round((part / whole) * 100));

const RESULT_LETTER: Record<IPlayerMatchHistory["result"], string> = { WIN: "W", DRAW: "D", LOSS: "L" };
const RESULT_WORD: Record<IPlayerMatchHistory["result"], string> = { WIN: "Won", DRAW: "Drew", LOSS: "Lost" };

const plural = (count: number, word: string, many = `${word}s`) => `${count} ${count === 1 ? word : many}`;
const matchCount = (count: number) => plural(count, "match", "matches");

/** "2 goals, 1 assist", or nothing when there were neither. */
const output = (goals: number, assists: number) =>
    [goals > 0 && plural(goals, "goal"), assists > 0 && plural(assists, "assist")].filter(Boolean).join(", ");

const contribution = (match: IPlayerMatchHistory) => output(match.goalsScored, match.assists);

/** A hover card in the page's navy, quick to open: the details behind a number. */
const Tip = ({ title, children }: { title: React.ReactNode; children: React.ReactElement }) => (
    <Tooltip title={<div className="pf-tip">{title}</div>} color="#0E1830" mouseEnterDelay={0.08}>
        {children}
    </Tooltip>
);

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
    // Your own profile talks to you ("My match log", "your team"); anyone else's talks about them.
    const mine = (title: string) => (isOwn ? `My ${title.charAt(0).toLowerCase()}${title.slice(1)}` : title);
    const their = isOwn ? "your" : "their";
    const they = isOwn ? "you" : "they";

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
    const [showAllCompetitions, setShowAllCompetitions] = useState(false);
    const [paymentsShown, setPaymentsShown] = useState(LIST_STEP);
    const [turnsShown, setTurnsShown] = useState(LIST_STEP);
    // Season and competition type narrow the match log and the performance tab; the hero and the
    // overview stay career-wide.
    const [filter, setFilter] = useState<LogFilter>(ALL_MATCHES);
    const [competitionPick, setCompetitionPick] = useState<string | null>(null);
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
    const career = useMemo(() => performanceOf(matches), [matches]);
    const highlights = useMemo(() => highlightsOf(matches), [matches]);

    // The filter offers only what the log has: seasons it covers, and a type when it has both.
    const seasons = useMemo(() => seasonsIn(matches), [matches]);
    const hasBothKinds = useMemo(() => {
        const weekly = matches.filter(match => isWeeklySession(match.tournamentName)).length;
        return weekly > 0 && weekly < matches.length;
    }, [matches]);
    const filtered = useMemo(() => filterMatches(matches, filter), [matches, filter]);
    const isFiltered = filter.season !== ALL_MATCHES.season || filter.kind !== ALL_MATCHES.kind;
    const logGroups = useMemo(() => groupByCompetition(filtered), [filtered]);

    // Performance covers the filtered log, or one competition of it.
    const competitions = useMemo(() => competitionsOf(filtered), [filtered]);
    const picked = competitions.find(competition => competition.name === competitionPick) ?? null;
    const scope = picked?.matches ?? filtered;
    const performance = useMemo(() => performanceOf(scope), [scope]);

    // Turning up is counted over every matchday the club held, so it goes with all competitions only.
    const showAttendance = !picked && filter.kind === "all";
    const { data: attendanceData, isFetching: isLoadingAttendance } = useGetPlayerAttendanceQuery(
        { year: filter.season === "all" ? undefined : Number(filter.season), activeOnly: false },
        { skip: !showAttendance || !viewingId }
    );
    const attendance = attendanceData?.content?.find(row => row.playerId === viewingId);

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
    // The club moved from Skype to Microsoft Teams; the server still calls the field skypeId.
    const teamsId = hasText(profile?.skypeId) ? profile!.skypeId.trim() : null;
    const employeeId = hasText(profile?.employeeId) ? profile!.employeeId.trim() : null;
    const email = profile?.email || (isOwn ? loginInfo.email : "");
    const appearances = stats?.matchesPlayed;
    const statsReady = !!statsData;
    const club = statsData?.content;

    // What a player page leads with under the name, all from what the club has recorded.
    const latestTeam = matches[0]?.teamName;
    const debut = matches[matches.length - 1]?.matchDate;
    const facts = [
        latestTeam && { label: "Team", value: latestTeam, title: `Played for ${latestTeam} in ${their} latest match` },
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

            <div className="pf-hero__actions">
                {/* Points are anyone's to see: the official point system, match by match. */}
                <button type="button" className="pf-hbtn" onClick={() => navigate(`/rankings/players/${viewingId}`)}>
                    <RiseOutlined />
                    <span>Points</span>
                </button>
                {(isOwn || isAdmin) && (
                    /* The edit is the main action, in gold; the password sits beside it, quieter. */
                    isOwn ? (
                        <>
                            <button type="button" className="pf-hbtn pf-hbtn--main" onClick={() => setSettingsTab("details")} disabled={!profile}>
                                <EditOutlined />
                                <span>Edit profile</span>
                            </button>
                            <button type="button" className="pf-hbtn" onClick={() => setSettingsTab("password")} disabled={!profile}>
                                <LockOutlined />
                                <span>Password</span>
                            </button>
                        </>
                    ) : (
                        <button type="button" className="pf-hbtn pf-hbtn--main" onClick={() => navigate(`/players/${viewingId}/edit`)}>
                            <EditOutlined />
                            <span>Edit player</span>
                        </button>
                    )
                )}
            </div>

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

    // A match in the form strip, on hover: the result, who against, when, and what they did in it.
    const formTip = (match: IPlayerMatchHistory) => {
        const when = getMatchDateParts(match.matchDate);
        return (
            <>
                <b>
                    {RESULT_WORD[match.result]} {match.teamScore}–{match.opponentScore}{" "}
                    <span className="pf-tip__soft">vs</span> {match.opponentTeamName || "—"}
                </b>
                <span className="pf-tip__soft">
                    {when ? `${when.weekday} ${when.day} ${when.month} ${when.year}` : ""}
                    {match.tournamentName ? ` · ${match.tournamentName}` : ""}
                </span>
                <span>{contribution(match) || "No goals or assists"}</span>
            </>
        );
    };
    // Goals and assists on the chips themselves, when any of the five has some.
    const formHasOutput = lastFive.some(match => match.goalsScored > 0 || match.assists > 0);

    const formBlock = (
        <div className="pf-ov">
            <h2 className="pf-ov__title">
                Form <span className="pf-ov__hint">last 5, newest right</span>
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
                                <Tip title={formTip(match)}>
                                    <Link
                                        to={`/fixtures/${match.matchId}`}
                                        className={`pf-form__match pf-form__match--${match.result.toLowerCase()}`}
                                        aria-label={`${dayLabel(match.matchDate)}: ${fixtureLine(match)}`}
                                    >
                                        <span className={`pf-res pf-res--${match.result.toLowerCase()}`}>{RESULT_LETTER[match.result]}</span>
                                        <span className="pf-form__score">
                                            {match.teamScore}–{match.opponentScore}
                                        </span>
                                        {formHasOutput && (
                                            <span className="pf-form__did">
                                                {match.goalsScored > 0 && <b className="pf-form__g">{match.goalsScored}G</b>}
                                                {match.assists > 0 && <b className="pf-form__a">{match.assists}A</b>}
                                            </span>
                                        )}
                                    </Link>
                                </Tip>
                            </li>
                        ))}
                    </ol>
                    <div className="pf-record" aria-label={`${record.w} won, ${record.d} drawn, ${record.l} lost`}>
                        <span className="pf-record__counts">
                            <b className="pf-w">{record.w}W</b> <b className="pf-d">{record.d}D</b> <b className="pf-l">{record.l}L</b>
                        </span>
                        <span className="pf-record__bar" aria-hidden>
                            {(
                                [
                                    ["w", record.w, "won"],
                                    ["d", record.d, "drawn"],
                                    ["l", record.l, "lost"],
                                ] as Array<[string, number, string]>
                            ).map(
                                ([key, count, word]) =>
                                    count > 0 && (
                                        <Tip key={key} title={`${count} ${word} · ${percent(count, played)}%`}>
                                            <span style={{ flex: count }} className={`pf-record__${key}`} />
                                        </Tip>
                                    )
                            )}
                        </span>
                        <span className="pf-record__rate">{percent(record.w, played)}% won</span>
                    </div>
                    <dl className="pf-ov__foot pf-duo">
                        {run && (
                            <div className="pf-duo__cell">
                                <dt>Current run</dt>
                                <dd className={`pf-run--${run.kind}`}>{runLabel(run)}</dd>
                            </div>
                        )}
                        <div className="pf-duo__cell">
                            <dt>Last {lastFive.length}</dt>
                            <dd>{output(lastFiveTally.goals, lastFiveTally.assists) || "No goals or assists"}</dd>
                        </div>
                    </dl>
                </>
            )}
        </div>
    );

    // Each rate against everyone with enough appearances for a rate to mean something: a meter list,
    // one hue, the bar filled by the share of those players they are level with or ahead of.
    const rateRows = (
        [
            { stat: "goalsScored", label: "Goals", one: "goal", unit: "goals" },
            { stat: "assists", label: "Assists", one: "assist", unit: "assists" },
            { stat: "goalsAndAssists", label: "G+A", one: "goal or assist", unit: "goals and assists" },
        ] as Array<{ stat: CareerStat; label: string; one: string; unit: string }>
    ).map(row => ({ ...row, value: perMatch(stats?.[row.stat], appearances), rank: club ? rateRank(club, viewingId, row.stat) : null }));

    // Each card once: a second yellow is the sending-off, not a third card.
    const cardCounts = (from: { yellowCards: number; secondYellows: number; straightReds: number }) => (
        <>
            <Tip title={plural(from.yellowCards, "yellow card")}>
                <span>
                    <i className="pf-card-icon pf-card-icon--yellow" /> {from.yellowCards}
                </span>
            </Tip>
            {from.secondYellows > 0 && (
                <Tip title={`Sent off on a second yellow ${from.secondYellows === 1 ? "once" : `${from.secondYellows} times`}`}>
                    <span>
                        <i className="pf-card-icon pf-card-icon--second" /> {from.secondYellows}
                    </span>
                </Tip>
            )}
            <Tip title={plural(from.straightReds, "straight red card")}>
                <span>
                    <i className="pf-card-icon pf-card-icon--red" /> {from.straightReds}
                </span>
            </Tip>
        </>
    );

    const perMatchBlock = (
        <div className="pf-ov">
            <h2 className="pf-ov__title">
                Per match <span className="pf-ov__hint">club rank</span>
            </h2>
            <ul className="pf-meters">
                {rateRows.map(row => (
                    <Tip
                        key={row.stat}
                        title={
                            <>
                                <b>
                                    {row.value} {row.unit} a match
                                </b>
                                <span>
                                    {plural(stats?.[row.stat] ?? 0, row.one, row.unit)} in {plural(appearances ?? 0, "appearance")}
                                </span>
                                <span className="pf-tip__soft">
                                    {row.rank
                                        ? row.rank.rank === 1
                                            ? `Best in the club, of ${row.rank.of} players with ${MIN_APPS_TO_RANK_RATES}+ appearances`
                                            : `${ordinal(row.rank.rank)} of ${row.rank.of} players with ${MIN_APPS_TO_RANK_RATES}+ appearances`
                                        : `Ranked from ${MIN_APPS_TO_RANK_RATES} appearances`}
                                </span>
                            </>
                        }
                    >
                        <li className="pf-meter">
                            <span className="pf-meter__label">{row.label}</span>
                            <span className="pf-meter__value">{row.value}</span>
                            <span className={`pf-meter__rank${row.rank && row.rank.rank <= 3 ? " is-top" : ""}`}>
                                {row.rank ? `#${row.rank.rank}` : "–"}
                            </span>
                            <span className="pf-meter__track" aria-hidden>
                                <span className="pf-meter__fill" style={{ width: `${Math.round((row.rank?.share ?? 0) * 100)}%` }} />
                            </span>
                        </li>
                    </Tip>
                ))}
            </ul>
            <div className="pf-ov__foot pf-ov__discipline">
                <span className="pf-faint">Cards</span>
                {cardCounts(career)}
            </div>
        </div>
    );

    // Contact details, each with a copy button that shows on hover.
    const copyText = async (what: string, text: string) => {
        try {
            await navigator.clipboard.writeText(text);
            messageApi.success(`${what.charAt(0).toUpperCase()}${what.slice(1)} copied`);
        } catch {
            messageApi.error("Couldn't copy. Select the text instead.");
        }
    };

    const infoRows = [
        employeeId && { label: "Employee ID", icon: <IdcardOutlined />, copy: "employee ID", value: employeeId, text: employeeId },
        phone && {
            label: "Phone",
            icon: <PhoneOutlined />,
            copy: "phone",
            value: (
                <a href={`tel:${phone.replace(/[^\d+]/g, "")}`} className="pf-link">
                    {phone}
                </a>
            ),
            text: phone,
        },
        email && {
            label: "Email",
            icon: <MailOutlined />,
            copy: "email",
            value: (
                <a href={`mailto:${email}`} className="pf-link">
                    {email}
                </a>
            ),
            text: email,
        },
        teamsId && { label: "MS Teams", icon: <TeamOutlined />, copy: "MS Teams ID", value: teamsId, text: teamsId },
    ].filter(Boolean) as Array<{ label: string; icon: React.ReactNode; copy: string; value: React.ReactNode; text: string }>;

    const infoRow = (row: (typeof infoRows)[number]) => (
        <div key={row.label} className="pf-info__row">
            <dt title={row.label}>
                <span className="pf-info__icon" aria-hidden>
                    {row.icon}
                </span>
                <span className="pf-info__label">{row.label}</span>
            </dt>
            <dd title={row.text}>{row.value}</dd>
            <Tip title={`Copy ${row.copy}`}>
                <button type="button" className="pf-info__copy" aria-label={`Copy ${row.copy}`} onClick={() => copyText(row.copy, row.text)}>
                    <CopyOutlined />
                </button>
            </Tip>
        </div>
    );
    // Where they play, on a small pitch beside the position's name; then the details, one a line.
    const infoBlock = (
        <div className="pf-ov">
            <h2 className="pf-ov__title">Player info</h2>
            <div className={`pf-idpos ${groupClass}`}>
                <PositionPitch position={position} />
                {code ? (
                    <div className="pf-idpos__text">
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
                <dl className="pf-info">{infoRows.map(infoRow)}</dl>
            )}
        </div>
    );

    // Records from the match log: the numbers a player page puts beside the totals. Each is a row
    // with an icon; one that is a single match opens it.
    const multiGoal = [
        highlights.hatTricks > 0 && plural(highlights.hatTricks, "hat-trick"),
        highlights.braces > 0 && plural(highlights.braces, "brace"),
    ].filter(Boolean);
    const highlightRows = [
        highlights.bestMatch && {
            label: "Best match",
            icon: <TrophyOutlined />,
            value: contribution(highlights.bestMatch),
            sub: `${fixtureLine(highlights.bestMatch)} · ${dayLabel(highlights.bestMatch.matchDate)}`,
            to: `/fixtures/${highlights.bestMatch.matchId}`,
        },
        highlights.biggestWin && {
            label: "Biggest win",
            icon: <FireOutlined />,
            value: `${highlights.biggestWin.teamScore}–${highlights.biggestWin.opponentScore}`,
            sub: `vs ${highlights.biggestWin.opponentTeamName || "—"} · ${dayLabel(highlights.biggestWin.matchDate)}`,
            to: `/fixtures/${highlights.biggestWin.matchId}`,
        },
        highlights.unbeaten && {
            label: "Unbeaten run",
            icon: <SafetyCertificateOutlined />,
            value: matchCount(highlights.unbeaten.length),
            sub: spanLabel(highlights.unbeaten.last.matchDate, highlights.unbeaten.first.matchDate),
        },
        played > 0 && {
            label: "Scored in",
            icon: <AimOutlined />,
            value: `${highlights.scoredIn} of ${matchCount(played)}`,
            sub: multiGoal.length > 0 ? multiGoal.join(" · ") : `${percent(highlights.scoredIn, played)}% of ${their} matches`,
        },
    ].filter(Boolean) as Array<{ label: string; icon: React.ReactNode; value: string; sub: string; to?: string }>;

    const highlightsBlock = (
        <div className="pf-ov">
            <h2 className="pf-ov__title">Highlights</h2>
            {isLoadingHistory ? (
                <Skeleton active title={false} paragraph={{ rows: 3 }} />
            ) : highlightRows.length === 0 ? (
                <span className="pf-faint pf-ov__empty">Records show here once {they} have played.</span>
            ) : (
                <ul className="pf-tiles">
                    {highlightRows.map(row => {
                        const inner = (
                            <>
                                <span className="pf-tile__icon" aria-hidden>
                                    {row.icon}
                                </span>
                                <span className="pf-tile__value">{row.value}</span>
                                <span className="pf-tile__sub">
                                    <b>{row.label}</b> · {row.sub}
                                </span>
                                <span className="pf-tile__go" aria-hidden>
                                    {row.to && <RightOutlined />}
                                </span>
                            </>
                        );
                        return (
                            <li key={row.label}>
                                {row.to ? (
                                    <Link to={row.to} className="pf-tile pf-tile--link" title={`${row.label}: ${row.sub}`}>
                                        {inner}
                                    </Link>
                                ) : (
                                    <div className="pf-tile" title={`${row.label}: ${row.sub}`}>
                                        {inner}
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );

    // ─── Cards ────────────────────────────────────────────────────────────────
    // Side by side on a wide page; on a phone they become tabs, one card at a time.
    const tabs: Array<{ key: PanelTab; label: string; count?: number }> = [
        { key: "matches", label: mine("Match log"), count: isLoadingHistory ? undefined : filtered.length },
        { key: "performance", label: mine("Performance") },
        ...(canViewPayments
            ? [{ key: "payments" as const, label: mine("Payments"), count: isLoadingPayments ? undefined : payments.length }]
            : []),
        ...(isOwn
            ? [{ key: "goalkeeping" as const, label: mine("Goalkeeping"), count: isLoadingGoalkeeping ? undefined : goalkeeping.length }]
            : []),
    ];
    // A tab this viewer can't see (say, after moving from their own profile to someone else's) falls back to the log.
    const activeTab: PanelTab = tabs.some(entry => entry.key === tab) ? tab : "matches";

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

    // What the filter is showing, in words: "Weekly sessions in 2026".
    const kindTitle = KINDS.find(kind => kind.key === filter.kind)!.title;
    const filterWords = `${kindTitle}${filter.season === "all" ? "" : ` in ${filter.season}`}`;

    const nothingFiltered = (
        <div className="pf-empty">
            <span>No matches for {filterWords.charAt(0).toLowerCase() + filterWords.slice(1)}.</span>
            <div className="pf-empty__actions">
                <button type="button" className="pf-more__btn" onClick={() => setFilter(ALL_MATCHES)}>
                    Show every match
                </button>
            </div>
        </div>
    );

    // Appearances count every completed match their team played; the log has only the matches with a
    // recorded line-up, so the two can differ. Say so rather than leave the numbers disagreeing.
    // (When filtered, the filter bar says what is shown.)
    const logNote =
        !isFiltered && appearances !== undefined && appearances !== matches.length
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

    // A number in a stat column: zeros stay in the column, faint, so every row reads across the same way.
    const statCell = (value: number, tone: string, title: string) => (
        <span className={`pf-log__n${value ? ` is-hit ${tone}` : ""}`} title={title}>
            {value}
        </span>
    );

    // Each card once: two yellows are a yellow and a sending-off, the red recorded with them not another.
    const statCells = (goals: number, assists: number, yellows: number, reds: number, secondYellows: number) => (
        <>
            {statCell(goals, "pf-num--goals", plural(goals, "goal"))}
            {statCell(assists, "pf-num--assists", plural(assists, "assist"))}
            {statCell(yellows, "pf-log__n--yc", plural(yellows, "yellow card"))}
            {statCell(
                reds,
                "pf-log__n--rc",
                secondYellows > 0
                    ? `${plural(reds, "red card")}, ${secondYellows === reds ? (reds === 1 ? "a second yellow" : "all second yellows") : `${secondYellows} for a second yellow`}`
                    : plural(reds, "red card")
            )}
        </>
    );

    const logRow = (match: IPlayerMatchHistory, oneDay: boolean) => {
        const when = getMatchDateParts(match.matchDate);
        const tone = match.result.toLowerCase();
        const score = `${match.teamScore}–${match.opponentScore}`;
        // Within one day the date is already on the header, so the row names the match instead.
        const lead = oneDay
            ? match.matchOrder
                ? `Match ${match.matchOrder}`
                : when?.time ?? "—"
            : when
              ? `${when.day} ${when.month}`
              : "—";
        const time = oneDay && !match.matchOrder ? null : when?.time;
        const secondYellow = match.yellowCards >= 2 ? 1 : 0;
        const opponent = match.opponentTeamName || "—";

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
                <span className="pf-log__opp" title={`${match.teamName || (isOwn ? "Your team" : "Their team")} vs ${opponent}`}>
                    <span className="pf-log__vs">vs</span>
                    {opponent}
                </span>
                <span className={`pf-log__res pf-log__res--${tone}`} title={`${RESULT_WORD[match.result]} ${score}`}>
                    <b>{RESULT_LETTER[match.result]}</b>
                    {score}
                </span>
                {statCells(
                    match.goalsScored,
                    match.assists,
                    match.yellowCards - secondYellow,
                    secondYellow || match.redCards,
                    secondYellow
                )}
            </li>
        );
    };

    const noMatches = empty(isOwn ? "No matches yet. Your results show here after your first matchday." : "No matches yet.");

    const matchesTable = isLoadingHistory
        ? skeletonRows
        : matches.length === 0
          ? noMatches
          : filtered.length === 0
            ? nothingFiltered
            : (
                <>
                    <div className="pf-log" aria-label="Match log">
                        <div className="pf-log__cols">
                            <span>Match</span>
                            <span>Opponent</span>
                            <span>Result</span>
                            <span title="Goals">G</span>
                            <span title="Assists">A</span>
                            <span title="Yellow cards">YC</span>
                            <span title="Red cards, a second yellow included">RC</span>
                        </div>
                        {shownGroups.map(group => {
                            const newest = group.matches[0];
                            const oldest = group.matches[group.matches.length - 1];
                            const first = getMatchDateParts(oldest.matchDate);
                            const last = getMatchDateParts(newest.matchDate);
                            const oneDay = !!first && !!last && sameDay(first, last);
                            const teams = Array.from(new Set(group.matches.map(match => match.teamName).filter(Boolean))).join(", ");
                            // The whole competition's numbers, in the same columns as its matches.
                            const sum = performanceOf(group.matches);
                            return (
                                <section key={group.key} className="pf-log__group" aria-label={group.name}>
                                    <header className="pf-log__head">
                                        <div className="pf-log__title">
                                            <h3 className="pf-log__name" title={group.name}>
                                                {group.name}
                                            </h3>
                                            <span
                                                className="pf-log__meta"
                                                aria-label={`${spanLabel(newest.matchDate, oldest.matchDate)}, ${matchCount(sum.apps)}: ${sum.w} won, ${sum.d} drawn, ${sum.l} lost`}
                                            >
                                                {spanLabel(newest.matchDate, oldest.matchDate)}
                                                {teams && (
                                                    <>
                                                        {" · for "}
                                                        <b>{teams}</b>
                                                    </>
                                                )}
                                                {" · "}
                                                <span className="pf-log__record">
                                                    <b className="pf-w">{sum.w}W</b> <b className="pf-d">{sum.d}D</b> <b className="pf-l">{sum.l}L</b>
                                                </span>
                                            </span>
                                        </div>
                                        {statCells(sum.goals, sum.assists, sum.yellowCards, sum.secondYellows + sum.straightReds, sum.secondYellows)}
                                    </header>
                                    <ol className="pf-log__rows">{group.rows.map(match => logRow(match, oneDay))}</ol>
                                </section>
                            );
                        })}
                    </div>
                    {(filtered.length > MATCHES_SHOWN || logNote) && (
                        <div className="pf-tfoot">
                            <span className="pf-tfoot__note">{logNote}</span>
                            {filtered.length > MATCHES_SHOWN && (
                                <button type="button" className="pf-more__btn" onClick={() => setShowAllMatches(value => !value)}>
                                    {showAllMatches ? `Show the last ${MATCHES_SHOWN}` : `Show all ${filtered.length}`}
                                </button>
                            )}
                        </div>
                    )}
                </>
            );

    // ─── Performance ──────────────────────────────────────────────────────────
    // A summary of the filtered log or of one competition in it, picked from the list in its header
    // or from the table under it: the totals in one strip, then the rates as meters (one hue, the
    // value in text ink and where it comes from under the bar).
    const participation = goalParticipation(performance);
    const contributions = performance.goals + performance.assists;
    const rates = [
        {
            key: "participation",
            label: "Goal participation",
            value: participation === null ? "–" : `${Math.round(participation * 100)}%`,
            share: participation ?? 0,
            sub:
                performance.teamGoals === 0
                    ? `${isOwn ? "Your" : "Their"} team didn't score`
                    : `Scored or set up ${contributions} of ${plural(performance.teamGoals, "team goal")}`,
            title: `Goals plus assists, as a share of the goals ${their} team scored in these matches`,
        },
        {
            key: "wins",
            label: "Win rate",
            value: `${percent(performance.w, performance.apps)}%`,
            share: performance.apps ? performance.w / performance.apps : 0,
            sub: `Won ${performance.w} of ${matchCount(performance.apps)}`,
            title: `${performance.w} won, ${performance.d} drawn, ${performance.l} lost`,
        },
        showAttendance && {
            key: "attendance",
            label: "Attendance",
            value: isLoadingAttendance ? "…" : attendance && attendance.eligibleTournaments > 0 ? `${Math.round(attendance.attendanceRate)}%` : "–",
            share: !isLoadingAttendance && attendance ? attendance.attendanceRate / 100 : 0,
            sub: isLoadingAttendance
                ? "Counting matchdays"
                : !attendance || attendance.eligibleTournaments === 0
                  ? "No matchdays counted yet"
                  : `Played ${attendance.played} of ${plural(attendance.eligibleTournaments, "matchday")}` +
                    (attendance.confirmedButNotPlayed > 0 ? ` · ${attendance.confirmedButNotPlayed} said yes, didn't play` : ""),
            title: `Matchdays ${they} were named in a team for, out of those held since ${they} joined, leaving out months ${they} were on hold`,
        },
    ].filter(Boolean) as Array<{ key: string; label: string; value: string; share: number; sub: string; title: string }>;

    const totals: Array<{ label: string; value: React.ReactNode; tone?: string; title?: string }> = [
        { label: "Appearances", value: performance.apps },
        { label: "Goals", value: performance.goals, tone: "pf-num--goals" },
        { label: "Assists", value: performance.assists, tone: "pf-num--assists" },
        {
            label: "G+A per match",
            value: perMatch(contributions, performance.apps),
            tone: "pf-num--ga",
            title: `${contributions} goals and assists in ${matchCount(performance.apps)}`,
        },
        {
            label: "Record",
            value: (
                <>
                    <b className="pf-w">{performance.w}W</b> <b className="pf-d">{performance.d}D</b> <b className="pf-l">{performance.l}L</b>
                </>
            ),
            title: `${performance.w} won, ${performance.d} drawn, ${performance.l} lost`,
        },
        {
            label: "Cards",
            value: <span className="pf-cards">{cardCounts(performance)}</span>,
            title: "Yellow cards, second yellows and straight reds, each card counted once",
        },
    ];

    const scopeTitle = picked?.name ?? filterWords;
    const scopeMeta = scope.length > 0 ? spanLabel(scope[0].matchDate, scope[scope.length - 1].matchDate) : "";
    const pickedTeams = picked ? Array.from(new Set(picked.matches.map(match => match.teamName).filter(Boolean))).join(", ") : "";

    // The latest few, and the picked one wherever it falls, so the pick is always marked in the table.
    const shownCompetitions = showAllCompetitions
        ? competitions
        : competitions.filter((competition, index) => index < COMPETITIONS_SHOWN || competition === picked);
    const pickCompetition = (name: string | null) => setCompetitionPick(current => (current === name ? null : name));

    const competitionRow = (key: string, name: string, line: ReturnType<typeof performanceOf>, on: boolean, onPick: () => void, all = false) => (
        <div key={key} className={`pf-tr pf-comp${on ? " is-on" : ""}${all ? " pf-comp--all" : ""}`} role="row">
            <span role="cell" className="pf-comp__name">
                <button type="button" className="pf-row-link pf-comp__pick" aria-pressed={on} onClick={onPick} title={name}>
                    {name}
                </button>
            </span>
            <span role="cell" className="pf-c pf-strong">{line.apps}</span>
            <span role="cell" className="pf-c pf-w">{line.w}</span>
            <span role="cell" className="pf-c pf-d">{line.d}</span>
            <span role="cell" className="pf-c pf-l">{line.l}</span>
            <span role="cell" className={`pf-c${line.goals ? " pf-hit pf-num--goals" : " pf-zero"}`}>{line.goals}</span>
            <span role="cell" className={`pf-c${line.assists ? " pf-hit pf-num--assists" : " pf-zero"}`}>{line.assists}</span>
        </div>
    );

    const performanceTab = isLoadingHistory
        ? skeletonRows
        : matches.length === 0
          ? empty("Numbers show here after the first matchday.")
          : filtered.length === 0
            ? empty("Nothing to count for this filter.")
            : (
                  <>
                      <div className="pf-perf" aria-label={`Performance: ${scopeTitle}`}>
                          <header className="pf-perf__head">
                              <h3 className="pf-perf__name" title={scopeTitle}>
                                  {scopeTitle}
                              </h3>
                              <span className="pf-perf__meta">
                                  {scopeMeta}
                                  {pickedTeams && (
                                      <>
                                          {scopeMeta && " · "}
                                          {"for "}
                                          <b>{pickedTeams}</b>
                                      </>
                                  )}
                              </span>
                              {competitions.length > 1 && (
                                  <select
                                      className="pf-select pf-perf__pick"
                                      aria-label="Competition"
                                      value={picked?.name ?? ""}
                                      onChange={event => setCompetitionPick(event.target.value || null)}
                                  >
                                      <option value="">{filter.kind === "all" ? "All competitions" : `All ${kindTitle.toLowerCase()}`}</option>
                                      {competitions.map(competition => (
                                          <option key={competition.name} value={competition.name}>
                                              {competition.name} ({competition.matches.length})
                                          </option>
                                      ))}
                                  </select>
                              )}
                          </header>

                          <dl className="pf-totals">
                              {totals.map(total => (
                                  <div key={total.label} className={`pf-total${total.tone ? ` ${total.tone}` : ""}`} title={total.title}>
                                      <dt>{total.label}</dt>
                                      <dd>{total.value}</dd>
                                  </div>
                              ))}
                          </dl>

                          <ul className="pf-rates">
                              {rates.map(rate => (
                                  <li key={rate.key} className="pf-rate" title={rate.title}>
                                      <span className="pf-rate__label">{rate.label}</span>
                                      <span className="pf-rate__value">{rate.value}</span>
                                      <span className="pf-meter__track" aria-hidden>
                                          <span className="pf-meter__fill" style={{ width: `${Math.round(rate.share * 100)}%` }} />
                                      </span>
                                      <span className="pf-rate__sub">{rate.sub}</span>
                                  </li>
                              ))}
                          </ul>
                      </div>

                      {competitions.length > 1 && (
                          <>
                              <div className="pf-table pf-table--comps" role="table" aria-label="By competition">
                                  <div className="pf-tr pf-thead pf-comp" role="row">
                                      <span role="columnheader">By competition</span>
                                      <span role="columnheader" className="pf-c" title="Appearances">Apps</span>
                                      <span role="columnheader" className="pf-c" title="Won">W</span>
                                      <span role="columnheader" className="pf-c" title="Drawn">D</span>
                                      <span role="columnheader" className="pf-c" title="Lost">L</span>
                                      <span role="columnheader" className="pf-c" title="Goals">G</span>
                                      <span role="columnheader" className="pf-c" title="Assists">A</span>
                                  </div>
                                  {competitionRow("all", filter.kind === "all" ? "All competitions" : `All ${kindTitle.toLowerCase()}`, performanceOf(filtered), !picked, () => setCompetitionPick(null), true)}
                                  {shownCompetitions.map(competition =>
                                      competitionRow(
                                          competition.name,
                                          competition.name,
                                          performanceOf(competition.matches),
                                          picked?.name === competition.name,
                                          () => pickCompetition(competition.name)
                                      )
                                  )}
                              </div>
                              {competitions.length > COMPETITIONS_SHOWN && (
                                  <div className="pf-tfoot">
                                      <span className="pf-tfoot__note">Pick a competition to see its numbers above.</span>
                                      <button type="button" className="pf-more__btn" onClick={() => setShowAllCompetitions(value => !value)}>
                                          {showAllCompetitions ? `Show the latest ${COMPETITIONS_SHOWN}` : `Show all ${competitions.length}`}
                                      </button>
                                  </div>
                              )}
                          </>
                      )}
                  </>
              );

    // Ten at a time: "Show 10 more" until the end, and "Show less" back to ten once opened. On its own
    // row under the list, so the footer keeps its count and total on one line.
    const moreRow = (total: number, shown: number, setShown: (update: (shown: number) => number) => void) =>
        total > LIST_STEP && (
            <div className="pf-more-row">
                {shown < total && (
                    <button type="button" className="pf-more__btn" onClick={() => setShown(current => current + LIST_STEP)}>
                        Show {Math.min(LIST_STEP, total - shown)} more
                    </button>
                )}
                {shown > LIST_STEP && (
                    <button type="button" className="pf-more__btn" onClick={() => setShown(() => LIST_STEP)}>
                        Show less
                    </button>
                )}
            </div>
        );

    /** "Latest 10 of 34 payments", or just "4 payments" when they all fit. */
    const shownNote = (total: number, shown: number, word: string, many?: string) =>
        total > LIST_STEP ? `Latest ${Math.min(shown, total)} of ${plural(total, word, many)}` : plural(total, word, many);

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
                        {payments.slice(0, paymentsShown).map(payment => (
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
                    {/* Newest first; the total is always every payment. */}
                    {moreRow(payments.length, paymentsShown, setPaymentsShown)}
                    <div className="pf-tfoot">
                        <span className="pf-tfoot__note">{shownNote(payments.length, paymentsShown, "payment")}</span>
                        <span className="pf-tfoot__total" title={`All ${plural(payments.length, "payment")}`}>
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
                        {goalkeeping.slice(0, turnsShown).map((turn, index) => (
                            <div key={`${turn.roundNumber}-${turn.playedDate}`} className="pf-tr pf-gk" role="row">
                                <span role="cell" className="pf-faint">{goalkeeping.length - index}</span>
                                <span role="cell" className="pf-strong">Round {turn.roundNumber}</span>
                                <span role="cell" className="pf-r">{dayLabel(turn.playedDate)}</span>
                            </div>
                        ))}
                    </div>
                    {moreRow(goalkeeping.length, turnsShown, setTurnsShown)}
                    <div className="pf-tfoot">
                        <span className="pf-tfoot__note">
                            <img src={glovesImage} alt="" className="pf-gloves" />
                            {shownNote(goalkeeping.length, turnsShown, "turn")} in goal
                        </span>
                    </div>
                </>
            );

    // Season and type apply to the match log and performance together; payments and turns in goal
    // have their own dates. Offered only when the log has more than one season or both kinds.
    const showFilters = !isLoadingHistory && (seasons.length > 1 || hasBothKinds);
    const filterBar = showFilters && (
        <div className={`pf-filterbar club-rise${activeTab === "matches" || activeTab === "performance" ? "" : " is-off-narrow"}`}>
            <span className="pf-filterbar__what">
                <b>{filterWords}</b>
                <span className="pf-faint">
                    {isFiltered ? `${filtered.length} of ${matchCount(matches.length)}` : matchCount(matches.length)}
                </span>
            </span>
            <div className="pf-filters" role="group" aria-label="Filter the match log and performance">
                {seasons.length > 1 && (
                    <select
                        className="pf-select"
                        aria-label="Season"
                        value={filter.season}
                        onChange={event => setFilter(current => ({ ...current, season: event.target.value }))}
                    >
                        <option value="all">All seasons</option>
                        {seasons.map(season => (
                            <option key={season} value={season}>
                                {season}
                            </option>
                        ))}
                    </select>
                )}
                {hasBothKinds && (
                    <div className="pf-seg" role="radiogroup" aria-label="Competition type">
                        {KINDS.map(kind => (
                            <button
                                key={kind.key}
                                type="button"
                                role="radio"
                                aria-checked={filter.kind === kind.key}
                                className={`pf-seg__btn${filter.kind === kind.key ? " is-on" : ""}`}
                                title={kind.key === "weekly" ? "Competitions named “Weekly …”" : kind.title}
                                onClick={() => setFilter(current => ({ ...current, kind: kind.key }))}
                            >
                                {kind.label}
                            </button>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );

    const bodies: Record<PanelTab, React.ReactNode> = {
        matches: matchesTable,
        performance: performanceTab,
        payments: paymentsTable,
        goalkeeping: goalkeepingTable,
    };

    const card = (entry: (typeof tabs)[number]) => (
        <section
            key={entry.key}
            className={`pf-panel pf-card pf-card--${entry.key} club-rise${activeTab === entry.key ? " is-active" : ""}`}
            aria-label={entry.label}
        >
            <header className="pf-card__head">
                <h2 className="pf-card__title">{entry.label}</h2>
                {entry.count !== undefined && <span className="pf-tab__count">{entry.count}</span>}
            </header>
            {bodies[entry.key]}
        </section>
    );

    // Match log and performance in the first row; payments and turns in goal, whichever this viewer
    // may see, in the second.
    const topCards = tabs.filter(entry => entry.key === "matches" || entry.key === "performance");
    const bottomCards = tabs.filter(entry => entry.key === "payments" || entry.key === "goalkeeping");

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

            {viewingId > 0 && <TrophyCabinet playerId={viewingId} isOwn={isOwn} />}

            {/* Only on a phone: the cards as tabs, one at a time. */}
            <div className="pf-board__tabs pf-tabbar club-rise">
                <div className="pf-tabs" role="tablist" aria-label="Profile">
                    {tabs.map(entry => (
                        <button
                            key={entry.key}
                            type="button"
                            role="tab"
                            aria-selected={activeTab === entry.key}
                            className={`pf-tab${activeTab === entry.key ? " is-on" : ""}`}
                            onClick={() => setTab(entry.key)}
                        >
                            {entry.label}
                            {entry.count !== undefined && <span className="pf-tab__count">{entry.count}</span>}
                        </button>
                    ))}
                </div>
            </div>

            {filterBar}

            <div className="pf-row pf-row--top">{topCards.map(card)}</div>

            {bottomCards.length > 0 && (
                <div className={`pf-row pf-row--bottom${bottomCards.length === 1 ? " pf-row--single" : ""}`}>{bottomCards.map(card)}</div>
            )}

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
