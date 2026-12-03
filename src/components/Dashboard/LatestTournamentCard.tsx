import React, { useState } from 'react';
import { Typography, message, theme, Modal, List, Avatar, Skeleton } from 'antd';
import {
    UserOutlined,
    CheckCircleOutlined,
    CloseCircleOutlined,
    QuestionCircleOutlined,
    LockOutlined,
    ArrowRightOutlined,
} from '@ant-design/icons';
import {
    useGetLatestTournamentWithUserStatusQuery,
    useAddParticipationToTournamentMutation,
    useGetTournamentParticipantsListQuery,
} from '../../state/features/tournaments/tournamentsSlice';
import { useSelector } from 'react-redux';
import { selectLoginInfo } from '../../state/slices/loginInfoSlice';
import { Link } from 'react-router-dom';
import { TournamentPlayerInfoType } from '../../state/features/tournaments/tournamentTypes';
import { normalizeErrorMessage } from '../../utils/normalizeErrorMessage';
import { isRsvpUnchanged } from '../../utils/rsvpAnswer';
import { MatchdayHero, ReplyPanel, SquadPanel } from '../CommonAtoms/MatchdayHero';
import GoalKeeperPriorityDrawer from '../Tournaments/Atoms/GoalKeeperPriorityDrawer';
import { formatDayPhrase, serverTime } from '../../utils/matchTime';

const { Text } = Typography;

type RsvpValue = 'true' | 'false' | 'null';
type StatusKey = 'confirmed' | 'pending' | 'not-joining';

const CHOICES: { value: RsvpValue; label: string; icon: React.ReactNode; color: string }[] = [
    { value: 'true', label: "I'm in", icon: <CheckCircleOutlined />, color: '#43C46F' },
    { value: 'false', label: "I'm out", icon: <CloseCircleOutlined />, color: '#FF6B6B' },
    { value: 'null', label: 'Not sure', icon: <QuestionCircleOutlined />, color: '#D5DCE8' },
];

const getErrorMessage = (error: any) => {
    return normalizeErrorMessage(error, 'Failed to update participation status');
};

const LatestTournamentCard: React.FC = () => {
    const loginInfo = useSelector(selectLoginInfo);
    const [savingChoice, setSavingChoice] = useState<RsvpValue | null>(null);
    const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
    const [selectedStatus, setSelectedStatus] = useState<StatusKey | null>(null);
    const { token } = theme.useToken();

    const {
        data: latestTournamentData,
        isLoading,
        refetch
    } = useGetLatestTournamentWithUserStatusQuery();

    const latestTournamentId = latestTournamentData?.content?.tournament?.id;
    const tournamentStatus = latestTournamentData?.content?.tournament?.tournamentStatus;
    const { data: tournamentParticipantsData } = useGetTournamentParticipantsListQuery(
        { tournamentId: latestTournamentId ?? 0 },
        { skip: !latestTournamentId || tournamentStatus === 'CONCLUDED' }
    );

    const [addParticipationToTournament] = useAddParticipationToTournamentMutation();

    const handleParticipationChange = async (value: RsvpValue) => {
        if (!latestTournamentData?.content || !loginInfo.userId) return;

        let participationStatus: boolean | null = null;
        if (value === 'true') participationStatus = true;
        else if (value === 'false') participationStatus = false;

        // This card has no comment box, but the server rewrites the comment on every save, so it
        // has to send back whatever is already stored - posting "" here erased a note the member
        // had left on the tournament page.
        const myComment = tournamentParticipantsData?.content?.players
            ?.find((p) => p.playerId === Number(loginInfo.userId))?.comments ?? "";

        // Tapping the answer that is already active changes nothing, so skip the request rather than
        // re-sending the same answer.
        const unchanged = isRsvpUnchanged(
            { participationStatus: latestTournamentData.content.isUserParticipated, comments: myComment },
            { participationStatus, comments: myComment }
        );
        if (unchanged) {
            return;
        }

        setSavingChoice(value);

        try {
            const payload: any = {
                tournamentId: latestTournamentData.content.tournament.id,
                playerId: Number(loginInfo.userId),
                participationStatus,
                comments: myComment,
            };

            // Include tournamentParticipantId if it exists in the response
            if (latestTournamentData.content.tournamentParticipantId) {
                payload.tournamentParticipantId = latestTournamentData.content.tournamentParticipantId;
            }

            await addParticipationToTournament(payload).unwrap();

            const statusMessage = participationStatus === true
                ? "You're in! See you on matchday."
                : participationStatus === false
                ? 'Got it. You are marked as not playing.'
                : 'Answer cleared. Reply when you know.';

            message.success(statusMessage);
            refetch();
        } catch (error: any) {
            message.error(getErrorMessage(error));
        } finally {
            setSavingChoice(null);
        }
    };

    if (isLoading) {
        return (
            <div className="club-kpi" style={{ padding: 20 }}>
                <Skeleton active paragraph={{ rows: 3 }} />
            </div>
        );
    }

    // No match on or coming up: the dashboard drops the whole section, heading included.
    if (!latestTournamentData?.content) {
        return null;
    }

    const { tournament, totalParticipant, remainParticipant, totalPlayer, isUserParticipated, votingLockedByName, participationSource } = latestTournamentData.content;

    // Two ways the RSVP shuts: the coordinator closes it to pick teams, or kick-off arrives. The
    // backend rejects both, so the buttons have to reflect it rather than letting people click into
    // an error toast.
    const votingLocked = Boolean(tournament.votingLocked);
    // Server dates are UTC without an offset; read as local time they put kick-off hours early and
    // closed the RSVP buttons before the match had started.
    const kickoffAt = serverTime(tournament.tournamentDate);
    const kickoffPassed = Number.isFinite(kickoffAt) && kickoffAt <= Date.now();
    const votingClosed = votingLocked || kickoffPassed;
    const lockContact = votingLockedByName || 'a coordinator';
    const autoLocked = participationSource === 'AUTO_LOCK';
    const votingClosedReason = !votingLocked
        ? 'Kick-off has passed, so replies are closed.'
        // A No the lock wrote is not a decision this member made, and the plain "locked" wording
        // would leave them staring at an answer they never gave.
        : autoLocked
            ? `The team list was locked before you answered, so you are down as not playing. Contact ${lockContact} if you can make it.`
            : `Team list locked. Contact ${lockContact} to change your answer.`;

    const tournamentPlayers = tournamentParticipantsData?.content?.players || [];
    const hasPlayerStatusData = tournamentPlayers.length > 0;

    const confirmedCount = hasPlayerStatusData
        ? tournamentPlayers.filter((p) => p.participationStatus === true).length
        : totalParticipant;

    const notJoiningCount = hasPlayerStatusData
        ? tournamentPlayers.filter((p) => p.participationStatus === false).length
        : 0;

    const pendingCount = hasPlayerStatusData
        ? tournamentPlayers.filter((p) => p.participationStatus === null).length
        : remainParticipant;

    const getPlayersBySelectedStatus = (): TournamentPlayerInfoType[] => {
        if (!selectedStatus) return [];

        if (selectedStatus === 'confirmed') {
            return tournamentPlayers.filter((p) => p.participationStatus === true);
        }
        if (selectedStatus === 'not-joining') {
            return tournamentPlayers.filter((p) => p.participationStatus === false);
        }
        return tournamentPlayers.filter((p) => p.participationStatus === null);
    };

    const getPlayerColumns = (players: TournamentPlayerInfoType[]) => {
        const chunkSize = 10;
        const columns: TournamentPlayerInfoType[][] = [];

        for (let i = 0; i < players.length; i += chunkSize) {
            columns.push(players.slice(i, i + chunkSize));
        }

        return columns;
    };

    const getModalTitle = () => {
        if (selectedStatus === 'confirmed') return 'Confirmed Players';
        if (selectedStatus === 'not-joining') return 'Not Joining Players';
        return 'Pending Players';
    };

    const openStatusModal = (status: StatusKey) => {
        setSelectedStatus(status);
        setIsStatusModalOpen(true);
    };

    const selectedPlayers = getPlayersBySelectedStatus();
    const playerColumns = getPlayerColumns(selectedPlayers);
    const modalWidth = Math.min(Math.max(360, playerColumns.length * 270 + 64), 980);

    const answer: RsvpValue = isUserParticipated === true ? 'true' : isUserParticipated === false ? 'false' : 'null';

    return (
        <>
            <MatchdayHero
                tournamentDate={tournament.tournamentDate}
                title={tournament.name}
                venue={tournament.venueName}
                status={tournament.tournamentStatus}
                upcomingLabel="Upcoming"
                flags={votingLocked ? <span className="mdc-flag"><LockOutlined /> Team list locked</span> : undefined}
                actions={<GoalKeeperPriorityDrawer tournamentId={tournament.id} />}
            >
                <SquadPanel
                    confirmed={confirmedCount}
                    pending={pendingCount}
                    notJoining={notJoiningCount}
                    total={totalPlayer}
                    onOpen={openStatusModal}
                />

                <ReplyPanel
                    answer={isUserParticipated}
                    dayPhrase={formatDayPhrase(tournament.tournamentDate)}
                    busy={savingChoice !== null}
                    closedReason={votingClosed ? votingClosedReason : undefined}
                    outText={autoLocked ? "You're down as not playing." : undefined}
                    choices={CHOICES.map((opt) => ({
                        key: opt.value,
                        label: opt.label,
                        icon: opt.icon,
                        color: opt.color,
                        active: answer === opt.value,
                        saving: savingChoice === opt.value,
                        onSelect: () => handleParticipationChange(opt.value),
                    }))}
                    footer={
                        <Link className="mdc-call__cta" to={`/tournaments/join-tournament/${tournament.id}`}>
                            Matchday details <ArrowRightOutlined />
                        </Link>
                    }
                />
            </MatchdayHero>

            <Modal
                title={getModalTitle()}
                open={isStatusModalOpen}
                onCancel={() => setIsStatusModalOpen(false)}
                footer={null}
                width={modalWidth}
                styles={{
                    content: {
                        background: token.colorBgContainer,
                        border: `1px solid ${token.colorBorder}`,
                        borderRadius: 12,
                    },
                    header: {
                        background: 'transparent',
                        borderBottom: `1px solid ${token.colorBorderSecondary}`,
                        marginBottom: 12,
                    },
                    body: {
                        background: 'transparent',
                    },
                }}
            >
                {selectedPlayers.length === 0 ? (
                    <Text type="secondary">No players found for this status.</Text>
                ) : (
                    <div
                        style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: 16,
                            alignItems: 'flex-start',
                            justifyContent: playerColumns.length === 1 ? 'center' : 'flex-start',
                            paddingBottom: 4,
                        }}
                    >
                        {playerColumns.map((columnPlayers, columnIndex) => (
                            <div
                                key={`column-${columnIndex}`}
                                style={{
                                    minWidth: 240,
                                    flex: '0 0 240px',
                                    border: `1px solid ${token.colorBorder}`,
                                    borderRadius: 8,
                                    padding: '8px 10px',
                                    background: token.colorBgElevated,
                                }}
                            >
                                <Text
                                    type="secondary"
                                    style={{
                                        display: 'block',
                                        fontSize: 12,
                                        marginBottom: 8,
                                    }}
                                >
                                    Players {columnIndex * 10 + 1} - {columnIndex * 10 + columnPlayers.length}
                                </Text>

                                <List
                                    size="small"
                                    dataSource={columnPlayers}
                                    renderItem={(player) => (
                                        <List.Item
                                            style={{
                                                padding: '8px 0',
                                                borderBottom: `1px solid ${token.colorBorderSecondary}`,
                                            }}
                                        >
                                            <List.Item.Meta
                                                avatar={
                                                    <Avatar
                                                        size="small"
                                                        icon={<UserOutlined />}
                                                        style={{
                                                            background: token.colorPrimaryBg,
                                                            color: token.colorPrimary,
                                                        }}
                                                    />
                                                }
                                                title={
                                                    <span style={{ fontSize: 13, color: token.colorText, fontWeight: 600 }}>
                                                        {player.playerName}
                                                    </span>
                                                }
                                                description={
                                                    <span style={{ color: token.colorTextSecondary }}>
                                                        ID: {player.employeeId}
                                                    </span>
                                                }
                                            />
                                        </List.Item>
                                    )}
                                />
                            </div>
                        ))}
                    </div>
                )}
            </Modal>
        </>
    );
};

export default LatestTournamentCard;
