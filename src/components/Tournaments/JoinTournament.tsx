import React, { useState, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Select, Typography, Space, Skeleton, Input, Grid, theme, Card,
  Row, Col, Button, Segmented, Tag,
  Modal, List,
} from "antd";
import useJoinTournament from "../../hooks/useJoinTournament";
import PlayerAvatar from "../Util/PlayerAvatar";
import { TournamentPlayerInfoType } from "../../state/features/tournaments/tournamentTypes";
import DebouncedInput from "./Atoms/DebouncedInput";
import "./tournament.css";
import {
  CheckCircleOutlined, CloseCircleOutlined, SearchOutlined,
  TeamOutlined, StarFilled, MessageOutlined, LockOutlined,
  ArrowLeftOutlined, UsergroupAddOutlined, EditOutlined,
} from "@ant-design/icons";
import { useSelector } from "react-redux";
import { selectLoginInfo } from "../../state/slices/loginInfoSlice";
import GoalKeeperPriorityDrawer from "./Atoms/GoalKeeperPriorityDrawer";
import { toAbsolutePlayerPhotoUrl } from "../../utils/playerPhotoUtils";
import { club } from "../../theme/clubTheme";
import useIsMobile from "../../hooks/useIsMobile";
import { useGetMyTeamChatRoomQuery } from "../../state/features/teamChat/teamChatSlice";
import { useGetTournamentSummaryQuery } from "../../state/features/tournaments/tournamentsSlice";
import { MatchdayHero, ReplyPanel, SquadPanel } from "../CommonAtoms/MatchdayHero";
import { formatDayPhrase, serverTime } from "../../utils/matchTime";

const { Title, Text } = Typography;
const { Option } = Select;
const { useBreakpoint } = Grid;

type ParticipationFilter = "all" | "participating" | "not-participating" | "pending";
type SortOption = "name" | "status" | "employeeId";
interface TableRow extends TournamentPlayerInfoType { key: number; }

export default function JoinTournament() {
  const loginInfo    = useSelector(selectLoginInfo);
  const { id = "" } = useParams();
  const tournamentId = Number(id);
  const navigate     = useNavigate();
  const { players, isLoading, isUpdating, handleUpdate, nextTournament } =
    useJoinTournament(tournamentId);

  const [editedComments, setEditedComments] = useState<{ [key: number]: string }>({});
  const { token } = theme.useToken();
  const [searchTerm, setSearchTerm]               = useState("");
  const [participationFilter, setParticipationFilter] = useState<ParticipationFilter>("all");
  const [sortBy, setSortBy]                       = useState<SortOption>("name");
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [selectedStatus, setSelectedStatus]       = useState<"in" | "out" | "pending" | null>(null);
  const screens = useBreakpoint();
  const isMobileTable = useIsMobile(768);

  const loggedInPlayer = players.find(p => p.playerId === Number(loginInfo.userId));

  // Two ways the RSVP shuts: a coordinator closes it to pick teams, or kick-off arrives. The
  // backend rejects a locked answer, so the controls have to say so rather than letting someone
  // click into an error toast - which is all this page did before.
  //
  // Managers keep the escape hatch the backend grants them (requireVotingOpen lets them through):
  // editing one answer on request is exactly why members are told to contact someone rather than
  // just being refused.
  const isTournamentManager =
    loginInfo.roles.includes("ADMIN") || loginInfo.roles.includes("SUPERADMIN") ||
    loginInfo.roles.includes("COORDINATOR");
  const votingLocked  = Boolean(nextTournament?.votingLocked);
  // Server dates are UTC without an offset; `new Date()` would read them as local time and close
  // the answers hours before kick-off.
  const kickoffAt     = serverTime(nextTournament?.tournamentDate);
  const kickoffPassed = Number.isFinite(kickoffAt) && kickoffAt <= Date.now();
  const votingClosed  = (votingLocked || kickoffPassed) && !isTournamentManager;
  const lockContact   = nextTournament?.votingLockedByName || "a coordinator";
  const votingClosedReason = votingLocked
    ? `Team list locked. Contact ${lockContact} to change your answer.`
    : "Kick-off has passed - answers are closed.";

  // 204 when the caller is not on a team here, so `room` is simply null and the button stays hidden.
  const { data: teamChatRoom } = useGetMyTeamChatRoomQuery(tournamentId, { skip: !tournamentId });

  // The participants list carries no venue or status; the tournament summary does. Not
  // GET /tournaments/{id}: that one is admin-only and answers 302, which shows every visit as an error.
  const { data: tournamentSummary } = useGetTournamentSummaryQuery({ tournamentId }, { skip: !tournamentId });
  const tournamentInfo = tournamentSummary?.content?.[0];

  const { participatingPlayers, notParticipatingPlayers, pendingPlayers, filteredTableData } =
    useMemo(() => {
      let filtered = [...players];

      if (searchTerm) {
        filtered = filtered.filter(p =>
          p.playerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
          p.employeeId.toLowerCase().includes(searchTerm.toLowerCase())
        );
      }

      if (participationFilter !== "all") {
        filtered = filtered.filter(p =>
          participationFilter === "participating"     ? p.participationStatus === true  :
          participationFilter === "not-participating" ? p.participationStatus === false :
          p.participationStatus === null
        );
      }

      const sorted = [...filtered].sort((a, b) => {
        if (a.playerId === Number(loginInfo.userId)) return -1;
        if (b.playerId === Number(loginInfo.userId)) return 1;
        if (sortBy === "name")       return a.playerName.localeCompare(b.playerName);
        if (sortBy === "employeeId") return a.employeeId.localeCompare(b.employeeId);
        const rank = (s: boolean | null) => s === true ? 0 : s === null ? 1 : 2;
        return rank(a.participationStatus) - rank(b.participationStatus);
      });

      return {
        participatingPlayers:    players.filter(p => p.participationStatus === true),
        notParticipatingPlayers: players.filter(p => p.participationStatus === false),
        pendingPlayers:          players.filter(p => p.participationStatus === null),
        filteredTableData:       sorted.map(p => ({ ...p, key: p.playerId })) as TableRow[],
      };
    }, [players, searchTerm, participationFilter, sortBy, loginInfo.userId]);

  // ── Stat-box modal helpers ──────────────────────────────────────────────
  const openStatusModal = (status: "in" | "out" | "pending") => {
    setSelectedStatus(status);
    setIsStatusModalOpen(true);
  };

  const selectedPlayers =
    selectedStatus === "in"      ? participatingPlayers    :
    selectedStatus === "out"     ? notParticipatingPlayers :
    selectedStatus === "pending" ? pendingPlayers          :
    [];

  const getModalTitle = () =>
    selectedStatus === "in"      ? "Participating Players"     :
    selectedStatus === "out"     ? "Not Participating Players" :
    selectedStatus === "pending" ? "Pending Players"           :
    "";

  const chunkSize = 10;
  const playerColumns: TournamentPlayerInfoType[][] = [];
  for (let i = 0; i < selectedPlayers.length; i += chunkSize) {
    playerColumns.push(selectedPlayers.slice(i, i + chunkSize));
  }
  const modalWidth = Math.min(Math.max(360, playerColumns.length * 270 + 64), 980);

  // ── Loading ───────────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <Space direction="vertical" size="large" style={{ width: "100%" }}>
        <Card><Skeleton active paragraph={{ rows: 5 }} /></Card>
        <Card><Skeleton active paragraph={{ rows: 8 }} /></Card>
      </Space>
    );
  }

  // ── Main ──────────────────────────────────────────────────────────────────
  return (
    <Space direction="vertical" size="large" style={{ width: "100%" }}>

      {/* ── 0. Navigation bar ─────────────────────────────────────────── */}
      <div className="jt-navbar">
        <Button type="text" icon={<ArrowLeftOutlined />} onClick={() => navigate("/tournaments")}>
          All tournaments
        </Button>
      </div>

      {/* ── 1. Matchday hero: when, who's coming, your answer, the page's tools ── */}
      <MatchdayHero
        tournamentDate={nextTournament?.tournamentDate}
        title={nextTournament?.tournamentName}
        venue={tournamentInfo?.venueName}
        status={tournamentInfo?.tournamentStatus}
        upcomingLabel="Upcoming matchday"
        singleColumn={!loggedInPlayer}
        flags={votingLocked ? <span className="mdc-flag"><LockOutlined /> Team list locked</span> : undefined}
        actions={
          <>
            {/* The goalkeeper queue ranks only the players confirmed here, so it stays one click
                from where people confirm. */}
            <GoalKeeperPriorityDrawer tournamentId={tournamentId} />
            {/* Only once the line-up is out and the tournament is still running. Showing a disabled
                button the rest of the time would advertise a room that does not exist yet. */}
            {teamChatRoom?.open && (
              <Button icon={<MessageOutlined />} onClick={() => navigate(`/tournaments/team-chat/${tournamentId}`)}>
                Team Chat
              </Button>
            )}
            <Button
              className="mdc-action--primary"
              icon={<UsergroupAddOutlined />}
              onClick={() => navigate(`/tournaments/team-building/${tournamentId}`)}
            >
              Teams &amp; fixtures
            </Button>
          </>
        }
      >
        <SquadPanel
          confirmed={participatingPlayers.length}
          pending={pendingPlayers.length}
          notJoining={notParticipatingPlayers.length}
          total={players.length}
          onOpen={key => openStatusModal(key === "confirmed" ? "in" : key === "not-joining" ? "out" : "pending")}
        />

        {/* Your answer */}
        {loggedInPlayer && (
          <ReplyPanel
            answer={loggedInPlayer.participationStatus}
            dayPhrase={formatDayPhrase(nextTournament?.tournamentDate)}
            busy={isUpdating}
            closedReason={votingClosed ? votingClosedReason : undefined}
            choices={([
              { value: true, label: "Yes, I'm in", icon: <CheckCircleOutlined />, color: "#43C46F" },
              { value: false, label: "Can't make it", icon: <CloseCircleOutlined />, color: "#FF6B6B" },
            ] as const).map(opt => ({
              key: String(opt.value),
              label: opt.label,
              icon: opt.icon,
              color: opt.color,
              active: loggedInPlayer.participationStatus === opt.value,
              onSelect: () => handleUpdate(
                loggedInPlayer.playerId,
                editedComments[loggedInPlayer.playerId] ?? loggedInPlayer.comments ?? "",
                opt.value,
              ),
            }))}
          >
            <div className="mdc-note">
              <EditOutlined />
              <DebouncedInput
                className="mdc-comment"
                isDisabled={votingClosed}
                placeholder="Add a note for the organisers (optional)"
                debounceDuration={1000}
                onChange={value => {
                  setEditedComments(prev => ({ ...prev, [loggedInPlayer.playerId]: value }));
                  handleUpdate(loggedInPlayer.playerId, value, loggedInPlayer.participationStatus);
                }}
                value={editedComments[loggedInPlayer.playerId] ?? loggedInPlayer.comments ?? ""}
              />
            </div>
          </ReplyPanel>
        )}
      </MatchdayHero>

      {/* ── 3. Participants Table ────────────────────────────────────── */}
      <Card styles={{ body: { padding: "16px 20px 24px" } }}>

        {/* Controls — title row */}
        <Row gutter={[12, 8]} align="middle" style={{ marginBottom: 12 }}>
          <Col xs={24} sm={12}>
            <Space align="center" size={8}>
              <TeamOutlined style={{ fontSize: 15 }} />
              <Title level={4} style={{ margin: 0 }}>Tournament Participants</Title>
              <Tag>{filteredTableData.length}</Tag>
            </Space>
          </Col>
          <Col xs={24} sm={12} style={{ display: "flex", justifyContent: screens.sm ? "flex-end" : "flex-start" }}>
            <Space size={8} wrap>
              <Select
                className="jt-part-select"
                popupClassName="jt-part-dropdown"
                value={sortBy}
                onChange={setSortBy}
                size="small"
                style={{ width: 130 }}
              >
                <Option value="name">Sort by Name</Option>
                <Option value="employeeId">Sort by ID</Option>
                <Option value="status">Sort by Status</Option>
              </Select>
              <Segmented
                className="jt-part-segmented"
                size="small"
                value={participationFilter}
                onChange={v => setParticipationFilter(v as ParticipationFilter)}
                options={[
                  { label: "All",     value: "all"               },
                  { label: "In",      value: "participating"     },
                  { label: "Pending", value: "pending"           },
                  { label: "Out",     value: "not-participating" },
                ]}
              />
            </Space>
          </Col>
        </Row>

        {/* Search row */}
        <div style={{ marginBottom: 16 }}>
          <Input
            placeholder="Search by name or employee ID..."
            prefix={<SearchOutlined />}
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            allowClear
            style={{ maxWidth: 360 }}
          />
          {searchTerm && (
            <Text type="secondary" style={{ marginLeft: 12, fontSize: 12 }}>
              {filteredTableData.length} result(s)
            </Text>
          )}
        </div>

        {isMobileTable ? (
          filteredTableData.length === 0 ? (
            <Text type="secondary">No players found</Text>
          ) : (
            <Space direction="vertical" size={10} style={{ width: "100%" }}>
              {filteredTableData.map(r => {
                const isMe = r.playerId === Number(loginInfo.userId);
                const canEdit =
                  loginInfo.roles.includes("ADMIN") || loginInfo.roles.includes("SUPERADMIN") ||
                  isMe;
                const photoUrl = toAbsolutePlayerPhotoUrl(r.photoUrl);
                return (
                  <div
                    key={r.key}
                    style={{
                      border: `1px solid ${club.panelBorder}`,
                      borderRadius: 12,
                      padding: 12,
                      background: `linear-gradient(160deg, ${club.navySoft} 0%, ${club.navy} 55%, ${club.navyDeep} 100%)`,
                      borderLeft: `3px solid ${isMe ? token.colorPrimary : club.gold}`,
                      boxShadow: "0 2px 10px rgba(0, 0, 0, 0.35)",
                    }}
                  >
                    {/* Compact single row: identity + participation select */}
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <PlayerAvatar size={40} src={photoUrl} name={r.playerName}
                        style={{
                          flexShrink: 0,
                          backgroundColor: photoUrl ? undefined : club.navySoft,
                          color: club.goldSoft,
                          border: `2px solid ${isMe ? token.colorPrimary : club.gold}`,
                          fontWeight: 700,
                        }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        {/* Plain flex instead of <Space>: ant-space-item has no min-width:0,
                            so a long name would overflow the card instead of ellipsising. */}
                        <div style={{ display: "flex", alignItems: "center", gap: 5, minWidth: 0 }}>
                          <Text
                            strong
                            style={{ fontSize: 14, flex: 1, minWidth: 0 }}
                            ellipsis={{ tooltip: r.playerName }}
                          >
                            {r.playerName}
                          </Text>
                          {isMe && <StarFilled style={{ color: "#faad14", fontSize: 11, flexShrink: 0 }} />}
                          {r.isCaptain && <Tag color="gold" style={{ margin: 0, fontSize: 10, padding: "0 4px", lineHeight: "18px", flexShrink: 0 }}>C</Tag>}
                        </div>
                        <Text type="secondary" style={{ fontSize: 12, display: "block" }} ellipsis>ID: {r.employeeId}</Text>
                      </div>

                      {/* Action — participation only (comments hidden on mobile) */}
                      <Select
                        className="jt-part-select"
                        popupClassName="jt-part-dropdown"
                        value={r.participationStatus === true ? "true" : r.participationStatus === false ? "false" : "Select"}
                        onChange={v => handleUpdate(r.playerId, editedComments[r.playerId] ?? r.comments ?? "", v === "true")}
                        disabled={isUpdating || !canEdit || votingClosed}
                        style={{ width: 92, flexShrink: 0 }}
                        size="small"
                      >
                        <Option value="true"><Space><CheckCircleOutlined style={{ color: "#52c41a" }} />Yes</Space></Option>
                        <Option value="false"><Space><CloseCircleOutlined style={{ color: "#ff4d4f" }} />No</Space></Option>
                      </Select>
                    </div>
                  </div>
                );
              })}
            </Space>
          )
        ) : filteredTableData.length === 0 ? (
          <Text type="secondary">No players found</Text>
        ) : (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
              gap: 12,
            }}
          >
            {filteredTableData.map(r => {
              const isMe = r.playerId === Number(loginInfo.userId);
              const canEdit =
                loginInfo.roles.includes("ADMIN") || loginInfo.roles.includes("SUPERADMIN") ||
                isMe;
              const photoUrl = toAbsolutePlayerPhotoUrl(r.photoUrl);
              return (
                <div
                  key={r.key}
                  style={{
                    border: `1px solid ${club.panelBorder}`,
                    borderRadius: 10,
                    padding: 10,
                    background: `linear-gradient(160deg, ${club.navySoft} 0%, ${club.navy} 55%, ${club.navyDeep} 100%)`,
                    borderLeft: `3px solid ${isMe ? token.colorPrimary : club.gold}`,
                    boxShadow: "0 2px 10px rgba(0, 0, 0, 0.35)",
                  }}
                >
                  {/* Identity */}
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                    <PlayerAvatar size={34} src={photoUrl} name={r.playerName}
                      style={{
                        flexShrink: 0,
                        backgroundColor: photoUrl ? undefined : club.navySoft,
                        color: club.goldSoft,
                        border: `2px solid ${isMe ? token.colorPrimary : club.gold}`,
                        fontWeight: 700,
                      }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 4, minWidth: 0 }}>
                        <Text
                          strong
                          style={{ fontSize: 13, flex: 1, minWidth: 0 }}
                          ellipsis={{ tooltip: r.playerName }}
                        >
                          {r.playerName}
                        </Text>
                        {isMe && <StarFilled style={{ color: "#faad14", fontSize: 10, flexShrink: 0 }} />}
                        {r.isCaptain && <Tag color="gold" style={{ margin: 0, fontSize: 9, padding: "0 3px", lineHeight: "16px", flexShrink: 0 }}>C</Tag>}
                      </div>
                      <Text type="secondary" style={{ fontSize: 11, display: "block" }} ellipsis>ID: {r.employeeId}</Text>
                    </div>
                  </div>

                  {/* Participation select */}
                  <Select
                    className="jt-part-select"
                    popupClassName="jt-part-dropdown"
                    value={r.participationStatus === true ? "true" : r.participationStatus === false ? "false" : "Select"}
                    onChange={v => handleUpdate(r.playerId, editedComments[r.playerId] ?? r.comments ?? "", v === "true")}
                    disabled={isUpdating || !canEdit || votingClosed}
                    style={{ width: "100%", marginBottom: 8 }}
                    size="small"
                  >
                    <Option value="true"><Space><CheckCircleOutlined style={{ color: "#52c41a" }} />Yes</Space></Option>
                    <Option value="false"><Space><CloseCircleOutlined style={{ color: "#ff4d4f" }} />No</Space></Option>
                  </Select>

                  {/* Comments */}
                  <DebouncedInput
                    className="jt-part-comment"
                    isDisabled={!canEdit || votingClosed}
                    placeholder="Comment..."
                    debounceDuration={1000}
                    autoSize
                    maxRows={2}
                    onChange={value => {
                      setEditedComments(prev => ({ ...prev, [r.playerId]: value }));
                      handleUpdate(r.playerId, value, r.participationStatus);
                    }}
                    value={editedComments[r.playerId] ?? r.comments ?? ""}
                  />
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* ── Stat-box player list modal ───────────────────────────────── */}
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
            background: "transparent",
            borderBottom: `1px solid ${token.colorBorderSecondary}`,
            marginBottom: 12,
          },
          body: { background: "transparent" },
        }}
      >
        {selectedPlayers.length === 0 ? (
          <Text type="secondary">No players found for this status.</Text>
        ) : (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: 16,
              alignItems: "flex-start",
              justifyContent: playerColumns.length === 1 ? "center" : "flex-start",
              paddingBottom: 4,
            }}
          >
            {playerColumns.map((columnPlayers, columnIndex) => (
              <div
                key={`column-${columnIndex}`}
                style={{
                  minWidth: 240,
                  flex: "0 0 240px",
                  border: `1px solid ${token.colorBorder}`,
                  borderRadius: 8,
                  padding: "8px 10px",
                  background: token.colorBgElevated,
                }}
              >
                <Text
                  type="secondary"
                  style={{ display: "block", fontSize: 12, marginBottom: 8 }}
                >
                  Players {columnIndex * 10 + 1} - {columnIndex * 10 + columnPlayers.length}
                </Text>

                <List
                  size="small"
                  dataSource={columnPlayers}
                  renderItem={(player) => (
                    <List.Item
                      style={{
                        padding: "8px 0",
                        borderBottom: `1px solid ${token.colorBorderSecondary}`,
                      }}
                    >
                      <List.Item.Meta
                        avatar={
                          <PlayerAvatar
                            size="small"
                            src={toAbsolutePlayerPhotoUrl(player.photoUrl)}
                            name={player.playerName}
                            style={{
                              background: player.photoUrl ? undefined : token.colorPrimaryBg,
                              color: token.colorPrimary,
                            }}
                          />
                        }
                        title={
                          <span
                            title={player.playerName}
                            style={{
                              fontSize: 13, color: token.colorText, fontWeight: 600,
                              display: "block", overflow: "hidden",
                              textOverflow: "ellipsis", whiteSpace: "nowrap",
                            }}
                          >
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

    </Space>
  );
}
