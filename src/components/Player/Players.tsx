import React, { useMemo, useState } from "react";
import { Button, Dropdown, Input, Skeleton, Tooltip } from "antd";
import type { MenuProps } from "antd";
import {
  CloseOutlined,
  EditOutlined,
  EllipsisOutlined,
  EyeOutlined,
  KeyOutlined,
  MessageOutlined,
  PauseCircleOutlined,
  PhoneOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  TeamOutlined,
  UserAddOutlined,
} from "@ant-design/icons";
import { Link, useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import dayjs from "dayjs";
import IPlayer from "../../interfaces/IPlayer";
import IPlayerPause, { PAUSE_REASON_LABEL } from "../../interfaces/IPlayerPause";
import PlayerAvatar from "../Util/PlayerAvatar";
import { HeroStat } from "../CommonAtoms/ClubUI";
import { RolePill, byRank } from "../Admin/roleMeta";
import { useGetPlayersQuery } from "../../state/features/player/playerSlice";
import { useGetOpenPausesQuery } from "../../state/features/player/playerPauseSlice";
import { selectLoginInfo } from "../../state/slices/loginInfoSlice";
import { toAbsolutePlayerPhotoUrl } from "../../utils/playerPhotoUtils";
import { PositionGroup, positionCode, positionGroup, positionLabel } from "../../utils/playerStatsUtils";
import { club } from "../../theme/clubTheme";
import PlayerPauseModal from "./PlayerPauseModal";
import ResetPasswordModal from "./ResetPasswordModal";
import "./Players.css";

type PlayerFilter = "all" | "active" | "inactive" | "hold" | "noGk";

const INACTIVE_TONE = "#E0736B";
const HOLD_TONE = "#E6A23C";
const NO_GK_TONE = "#8792A8";

// An admin has switched "Goalkeeper Rotation" off for this player. Only active players count,
// since an inactive player is out of every rotation anyway. Compared with false on purpose,
// so a response without the field lists nobody instead of everybody.
const isOutOfGkRotation = (player: IPlayer) => Boolean(player.active) && player.gkEligible === false;

/** Empty strings, whitespace and placeholder dashes are no data. */
const hasText = (value?: string | null): value is string => {
  const trimmed = value?.trim();
  return !!trimmed && trimmed !== "—" && trimmed !== "-";
};

const initials = (name?: string) =>
  (name ?? "")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .toUpperCase()
    .substring(0, 2);

/** The lines of the team, for the position filter. */
const LINES: Array<{ key: PositionGroup; plural: string }> = [
  { key: "GK", plural: "goalkeepers" },
  { key: "DEF", plural: "defenders" },
  { key: "MID", plural: "midfielders" },
  { key: "FWD", plural: "forwards" },
];

/** Their line, or null with no position set (positionGroup alone would call that midfield). */
const lineOf = (player: IPlayer): PositionGroup | null =>
  positionCode(player.playingPosition) ? positionGroup(player.playingPosition) : null;

const holdText = (hold: IPlayerPause) =>
  `On hold since ${dayjs(hold.fromMonth).format("MMM YYYY")}: ${PAUSE_REASON_LABEL[hold.reason] ?? hold.reason}` +
  (hold.note ? `, ${hold.note}` : "");

function Players() {
  const navigate = useNavigate();
  const loginInfo = useSelector(selectLoginInfo);
  const isSuperAdmin = loginInfo.roles.includes("SUPERADMIN");
  const canManage = isSuperAdmin || loginInfo.roles.includes("ADMIN");
  const myId = Number(loginInfo.userId);

  // Always refetch on arrival: adding or editing a player doesn't invalidate this cache,
  // so a cached list could be stale.
  const { data: playersData, isLoading, isError, refetch } = useGetPlayersQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  // Every running hold in one call, so rows can be badged without a request each. Admin-only on the server.
  const { data: openPauses } = useGetOpenPausesQuery(undefined, { skip: !canManage });

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<PlayerFilter>("all");
  const [line, setLine] = useState<PositionGroup | null>(null);
  const [resetTarget, setResetTarget] = useState<IPlayer | null>(null);
  const [holdTarget, setHoldTarget] = useState<IPlayer | null>(null);

  const players = useMemo(() => playersData?.content ?? [], [playersData]);
  const holdByPlayer = useMemo(
    () => new Map((openPauses?.content ?? []).map((pause) => [pause.playerId, pause])),
    [openPauses]
  );

  // One definition of each filter, used by the counts and the list alike so they always agree.
  const matches = useMemo(() => {
    const tests: Record<PlayerFilter, (player: IPlayer) => boolean> = {
      all: () => true,
      active: (player) => Boolean(player.active),
      inactive: (player) => !player.active,
      hold: (player) => holdByPlayer.has(player.id),
      noGk: isOutOfGkRotation,
    };
    return tests;
  }, [holdByPlayer]);

  const counts = useMemo(() => {
    const result = {} as Record<PlayerFilter, number>;
    (Object.keys(matches) as PlayerFilter[]).forEach((key) => {
      result[key] = players.filter(matches[key]).length;
    });
    return result;
  }, [players, matches]);

  // The position chips count within the status filter, so their numbers match what a click shows.
  const inStatus = useMemo(() => players.filter(matches[filter]), [players, matches, filter]);
  const lineCounts = useMemo(() => {
    const result: Record<PositionGroup, number> = { GK: 0, DEF: 0, MID: 0, FWD: 0 };
    inStatus.forEach((player) => {
      const playerLine = lineOf(player);
      if (playerLine) result[playerLine] += 1;
    });
    return result;
  }, [inStatus]);
  // Without a single position on the books the chips would all read 0.
  const hasPositions = useMemo(() => players.some((player) => lineOf(player) !== null), [players]);

  // Active first, then by name: the order of a team sheet.
  const visiblePlayers = useMemo(() => {
    const term = search.trim().toLowerCase();
    const digits = term.replace(/D/g, "");
    return inStatus
      .filter((player) => !line || lineOf(player) === line)
      .filter(
        (player) =>
          !term ||
          player.name?.toLowerCase().includes(term) ||
          player.email?.toLowerCase().includes(term) ||
          player.employeeId?.toLowerCase().includes(term) ||
          player.skypeId?.toLowerCase().includes(term) ||
          // Phone numbers are typed with and without dashes.
          (digits.length >= 3 && player.mobileNo?.replace(/D/g, "").includes(digits))
      )
      .sort(
        (a, b) => Number(Boolean(b.active)) - Number(Boolean(a.active)) || (a.name ?? "").localeCompare(b.name ?? "")
      );
  }, [inStatus, line, search]);

  // ─── Header ───────────────────────────────────────────────────────────────
  const chip = (key: PlayerFilter, label: string, color: string | undefined, title: string) => (
    <HeroStat
      key={key}
      label={label}
      value={counts[key]}
      color={color}
      active={filter === key}
      // A second click on a filter goes back to everyone.
      onClick={() => setFilter(filter === key || key === "all" ? "all" : key)}
      title={title}
    />
  );

  const header = (
    // club-hero gives the strip its navy panel and the styling for the controls inside it.
    <section className="club-hero pl-head club-rise">
      <div className="pl-head__id">
        <span className="pl-head__badge" aria-hidden>
          <TeamOutlined />
        </span>
        <h1 className="pl-head__title">Players</h1>
      </div>
      <div className="pl-head__filters" role="group" aria-label="Filter players">
        {!isLoading && [
          chip("all", "All", undefined, "Everyone on the books"),
          chip("active", "Active", club.pitch, "Playing members"),
          chip("inactive", "Inactive", INACTIVE_TONE, "Former members, or switched off for now. They can't sign in."),
          // Admin-only: only admins get the holds, and only they can change the GK rotation.
          ...(canManage
            ? [
                chip("hold", "On hold", HOLD_TONE, "Excused from monthly contributions for now"),
                chip("noGk", "No GK", NO_GK_TONE, "Goalkeeper rotation switched off, so never ranked for a turn in goal"),
              ]
            : []),
        ]}
      </div>
      {canManage && (
        <Button type="primary" icon={<UserAddOutlined />} onClick={() => navigate("/player")} className="pl-head__add">
          Add player
        </Button>
      )}
    </section>
  );

  // ─── List ─────────────────────────────────────────────────────────────────
  const filterLabel: Record<PlayerFilter, string | null> = {
    all: null,
    active: "Active",
    inactive: "Inactive",
    hold: "On hold",
    noGk: "No GK",
  };
  const activeFilterLabel = filterLabel[filter];

  const toolbar = (
    <div className="pl-list__bar">
      <Input
        className="pl-search"
        allowClear
        prefix={<SearchOutlined />}
        placeholder="Search name, phone, email or ID…"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {hasPositions && (
        <div className="pl-lines" role="group" aria-label="Filter by position">
          {LINES.map(({ key, plural }) => (
            <button
              key={key}
              type="button"
              className={`pl-line pl-pos--${key.toLowerCase()}${line === key ? " is-on" : ""}`}
              aria-pressed={line === key}
              title={line === key ? "Show every position" : `Show only ${plural}`}
              onClick={() => setLine(line === key ? null : key)}
            >
              {key}
              <span className="pl-line__count">{lineCounts[key]}</span>
            </button>
          ))}
        </div>
      )}
      <span className="pl-list__count">
        {isLoading ? "Loading…" : `${visiblePlayers.length} of ${players.length}`}
        {activeFilterLabel && (
          <button type="button" className="pl-list__clear" onClick={() => setFilter("all")}>
            {activeFilterLabel} <CloseOutlined />
          </button>
        )}
      </span>
    </div>
  );

  const actionsMenu = (player: IPlayer): MenuProps["items"] => [
    { key: "view", icon: <EyeOutlined />, label: "View profile", onClick: () => navigate(`/players/${player.id}`) },
    { type: "divider" },
    { key: "reset", icon: <KeyOutlined />, label: "Reset password", onClick: () => setResetTarget(player) },
    {
      key: "hold",
      icon: <PauseCircleOutlined />,
      label: holdByPlayer.has(player.id) ? "End hold…" : "Put on hold…",
      onClick: () => setHoldTarget(player),
    },
    // Roles live on Role Management, which opens straight on this player's editor.
    ...(isSuperAdmin
      ? [
          {
            key: "roles",
            icon: <SafetyCertificateOutlined />,
            label: "Set roles",
            onClick: () => navigate(`/role-management?member=${player.id}`),
          },
        ]
      : []),
  ];

  const playerRow = (player: IPlayer) => {
    const isMe = player.id === myId;
    const hold = holdByPlayer.get(player.id);
    const code = positionCode(player.playingPosition);
    const roles = [...(player.roles ?? [])].filter((role) => role.name !== "PLAYER").sort(byRank);
    const phone = hasText(player.mobileNo) ? player.mobileNo.trim() : null;
    // Stored as skypeId: the club moved from Skype to Microsoft Teams and the field kept its name.
    const teamsId = hasText(player.skypeId) ? player.skypeId.trim() : null;
    const position = code ? (
      <span
        className={`pl-pos pl-pos--${positionGroup(player.playingPosition).toLowerCase()}`}
        title={positionLabel(player.playingPosition)}
      >
        {code}
      </span>
    ) : (
      <span className="pl-pos pl-pos--none" title="No position set">
        –
      </span>
    );
    const phoneLink = phone && (
      <a className="pl-contact__link" href={`tel:${phone.replace(/[^\d+]/g, "")}`} title={`Call ${player.name}`}>
        <PhoneOutlined /> {phone}
      </a>
    );

    return (
      <li key={player.id} className={`pl-row${player.active ? "" : " pl-row--inactive"}`}>
        <div className="pl-row__member">
          <PlayerAvatar
            src={toAbsolutePlayerPhotoUrl(player.photoUrl) || undefined}
            name={player.name}
            size={38}
            className="pl-avatar"
          >
            {initials(player.name)}
          </PlayerAvatar>
          <div className="pl-row__who">
            <div className="pl-row__name-line">
              {/* Stretched over the row, so anywhere on it opens the profile. */}
              <Link to={`/players/${player.id}`} className="pl-row__name" title={player.name}>
                {player.name}
              </Link>
              {isMe && <span className="pl-tag pl-tag--me">You</span>}
              {!player.active && <span className="pl-tag">Inactive</span>}
              {hold && (
                <Tooltip title={holdText(hold)}>
                  <span className="pl-tag pl-tag--hold">On hold</span>
                </Tooltip>
              )}
              {canManage && isOutOfGkRotation(player) && (
                <Tooltip title="Goalkeeper rotation is off, so they're never ranked for a turn in goal. Change it from Edit.">
                  <span className="pl-tag pl-tag--help">No GK</span>
                </Tooltip>
              )}
            </div>
            <div className="pl-row__email" title={player.email}>
              {player.email}
            </div>
            {/* Narrow lists fold position, phone and ID into one line here. */}
            <div className="pl-row__inline">
              {code && position}
              {phoneLink}
              {player.employeeId && <span className="pl-row__id-inline">{player.employeeId}</span>}
            </div>
          </div>
        </div>
        <div className="pl-row__pos">{position}</div>
        <div className="pl-contact">
          {phoneLink}
          {teamsId && (
            <span className="pl-contact__teams" title="MS Teams">
              <MessageOutlined /> {teamsId}
            </span>
          )}
          {!phone && !teamsId && <span className="pl-row__none">No contact</span>}
        </div>
        <div className="pl-row__id">{player.employeeId || "—"}</div>
        <div className="pl-row__roles">
          {roles.map((role) => (
            <RolePill key={role.id} name={role.name} />
          ))}
        </div>
        {canManage && (
          <div className="pl-row__action">
            <Button
              size="small"
              className="pl-btn"
              icon={<EditOutlined />}
              onClick={() => navigate(`/players/${player.id}/edit`)}
              aria-label={`Edit ${player.name}`}
            >
              Edit
            </Button>
            <Dropdown menu={{ items: actionsMenu(player) }} trigger={["click"]} placement="bottomRight">
              <Button size="small" className="pl-btn" icon={<EllipsisOutlined />} aria-label={`More for ${player.name}`} />
            </Dropdown>
          </div>
        )}
      </li>
    );
  };

  let list: React.ReactNode;
  if (isLoading) {
    list = (
      <ul className="pl-list__rows">
        {Array.from({ length: 7 }).map((_, i) => (
          <li key={i} className="pl-row pl-row--skeleton">
            <Skeleton active avatar={{ size: 38 }} title={{ width: "28%" }} paragraph={false} />
          </li>
        ))}
      </ul>
    );
  } else if (isError) {
    list = (
      <div className="pl-empty">
        <span className="pl-empty__text">Couldn't load the players.</span>
        <button type="button" className="pl-empty__btn" onClick={() => refetch()}>
          Try again
        </button>
      </div>
    );
  } else if (visiblePlayers.length === 0) {
    const term = search.trim();
    const lineWord = line ? LINES.find((entry) => entry.key === line)?.plural ?? null : null;
    const statusWord = activeFilterLabel?.toLowerCase() ?? null;
    const filtered = Boolean(lineWord || statusWord);
    // Say what was looked for, and offer to undo exactly that.
    let text: string;
    if (term) text = filtered ? `No players match "${term}" with these filters.` : `No players match "${term}".`;
    else if (statusWord && lineWord) text = `No ${lineWord} are ${statusWord} right now.`;
    else if (statusWord) text = `No players are ${statusWord} right now.`;
    else if (lineWord) text = `No ${lineWord} on the books.`;
    else text = "No players yet.";
    const action = term ? (filtered ? "Clear search and filters" : "Clear search") : filtered ? "Show all players" : null;
    list = (
      <div className="pl-empty">
        <span className="pl-empty__text">{text}</span>
        {action && (
          <button
            type="button"
            className="pl-empty__btn"
            onClick={() => {
              setSearch("");
              setFilter("all");
              setLine(null);
            }}
          >
            {action}
          </button>
        )}
      </div>
    );
  } else {
    list = <ul className="pl-list__rows">{visiblePlayers.map(playerRow)}</ul>;
  }

  return (
    <div className="pl-page">
      {header}
      <section className={`pl-list club-rise${canManage ? " pl-list--manage" : ""}`}>
        {toolbar}
        {list}
      </section>

      <ResetPasswordModal player={resetTarget} isSelf={resetTarget?.id === myId} onClose={() => setResetTarget(null)} />
      <PlayerPauseModal
        open={holdTarget !== null}
        playerId={holdTarget?.id ?? null}
        playerName={holdTarget?.name ?? ""}
        onClose={() => setHoldTarget(null)}
      />
    </div>
  );
}

export default Players;
