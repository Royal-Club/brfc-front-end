import React, { useMemo, useState } from "react";
import { Input, Skeleton } from "antd";
import type { MenuProps } from "antd";
import {
  CloseOutlined,
  EyeOutlined,
  KeyOutlined,
  PauseCircleOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  TeamOutlined,
  UserAddOutlined,
} from "@ant-design/icons";
import { useNavigate } from "react-router-dom";
import { useSelector } from "react-redux";
import IPlayer from "../../interfaces/IPlayer";
import { useGetPlayersQuery } from "../../state/features/player/playerSlice";
import { useGetOpenPausesQuery } from "../../state/features/player/playerPauseSlice";
import { selectLoginInfo } from "../../state/slices/loginInfoSlice";
import { PositionGroup } from "../../utils/playerStatsUtils";
import StadiumHeader, { SectionHeading } from "../CommonAtoms/StadiumHeader";
import PlayerCard from "./PlayerCard";
import PlayerPauseModal from "./PlayerPauseModal";
import ResetPasswordModal from "./ResetPasswordModal";
import { LINES, PlayerFilter, bySheetOrder, filterTests, lineOf, matchesSearch } from "./playerFilters";
import "./Players.css";

/** The scoreboard along the top: each count is also the filter for it. */
const BOARD: Array<{ key: PlayerFilter; label: string; tone: string; title: string; adminOnly?: boolean }> = [
  { key: "all", label: "All", tone: "#F5F7FA", title: "Everyone on the books" },
  { key: "active", label: "Active", tone: "#43C46F", title: "Playing members" },
  { key: "inactive", label: "Inactive", tone: "#E0736B", title: "Former members, or switched off for now. They can't sign in." },
  // Admin-only: only admins get the holds, and only they can change the GK rotation.
  { key: "hold", label: "On hold", tone: "#E6A23C", title: "Excused from monthly contributions for now", adminOnly: true },
  { key: "noGk", label: "No GK", tone: "#8792A8", title: "Goalkeeper rotation switched off, so never ranked for a turn in goal", adminOnly: true },
];

const FILTER_LABEL: Record<PlayerFilter, string | null> = {
  all: null,
  active: "Active",
  inactive: "Inactive",
  hold: "On hold",
  noGk: "No GK",
};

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
  // Every running hold in one call, so cards can be badged without a request each. Admin-only on the server.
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
  const tests = useMemo(() => filterTests(holdByPlayer), [holdByPlayer]);

  const counts = useMemo(() => {
    const result = {} as Record<PlayerFilter, number>;
    (Object.keys(tests) as PlayerFilter[]).forEach((key) => {
      result[key] = players.filter(tests[key]).length;
    });
    return result;
  }, [players, tests]);

  // The position chips count within the status filter, so their numbers match what a click shows.
  const inStatus = useMemo(() => players.filter(tests[filter]), [players, tests, filter]);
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

  const visiblePlayers = useMemo(
    () =>
      inStatus
        .filter((player) => !line || lineOf(player) === line)
        .filter((player) => matchesSearch(player, search))
        .sort(bySheetOrder),
    [inStatus, line, search]
  );

  // The squad, then the former members, each under its own heading once both are on the list.
  const groups = useMemo(
    () =>
      [
        { key: "active", title: "Active squad", players: visiblePlayers.filter((player) => player.active) },
        { key: "inactive", title: "Inactive", players: visiblePlayers.filter((player) => !player.active) },
      ].filter((group) => group.players.length > 0),
    [visiblePlayers]
  );

  const activeFilterLabel = FILTER_LABEL[filter];

  // ─── Header: the squad on a scoreboard ────────────────────────────────────
  const header = (
    <StadiumHeader icon={<TeamOutlined />} kicker="Club squad" title="Players">
      <div className="pl-board" role="group" aria-label="Filter players">
        {BOARD.filter((cell) => canManage || !cell.adminOnly).map((cell) => (
          <button
            key={cell.key}
            type="button"
            className={`pl-board__cell${filter === cell.key ? " is-on" : ""}`}
            style={{ "--tone": cell.tone } as React.CSSProperties}
            aria-pressed={filter === cell.key}
            title={cell.title}
            // A second click on a filter goes back to everyone.
            onClick={() => setFilter(filter === cell.key || cell.key === "all" ? "all" : cell.key)}
          >
            {/* The spaces between the parts are not drawn in a flex box, but are read out: "27 Active". */}
            <span className="pl-board__value">{isLoading ? "–" : counts[cell.key]}</span>{" "}
            <span className="pl-board__label">{cell.label}</span>
          </button>
        ))}
      </div>

      {canManage && (
        <button type="button" className="pl-hero__add" onClick={() => navigate("/player")} aria-label="Add player">
          <UserAddOutlined />
          <span className="pl-hero__add-text">Add player</span>
        </button>
      )}
    </StadiumHeader>
  );

  // ─── Toolbar ──────────────────────────────────────────────────────────────
  const toolbar = (
    <div className="pl-bar club-rise">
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
              className={`pl-line pos-tone--${key.toLowerCase()}${line === key ? " is-on" : ""}`}
              aria-pressed={line === key}
              title={line === key ? "Show every position" : `Show only ${plural}`}
              onClick={() => setLine(line === key ? null : key)}
            >
              <span className="pl-line__dot" aria-hidden />
              {key}{" "}
              <span className="pl-line__count">{lineCounts[key]}</span>
            </button>
          ))}
        </div>
      )}
      <span className="pl-bar__count">
        {isLoading ? "Loading…" : `${visiblePlayers.length} of ${players.length}`}
        {activeFilterLabel && (
          <button type="button" className="pl-bar__clear" onClick={() => setFilter("all")}>
            {activeFilterLabel} <CloseOutlined />
          </button>
        )}
      </span>
    </div>
  );

  // ─── Cards ────────────────────────────────────────────────────────────────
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

  const card = (player: IPlayer) => (
    <PlayerCard
      key={player.id}
      player={player}
      isMe={player.id === myId}
      hold={holdByPlayer.get(player.id)}
      manage={
        canManage
          ? { onEdit: () => navigate(`/players/${player.id}/edit`), menu: actionsMenu(player) }
          : undefined
      }
    />
  );

  let roster: React.ReactNode;
  if (isLoading) {
    roster = (
      <ul className="pl-grid" aria-label="Loading players">
        {Array.from({ length: 8 }).map((_, i) => (
          <li key={i} className="pl-card pl-card--skeleton">
            <Skeleton active avatar={{ size: 56 }} title={{ width: "60%" }} paragraph={{ rows: 2 }} />
          </li>
        ))}
      </ul>
    );
  } else if (isError) {
    roster = (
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
    roster = (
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
    const withHeadings = groups.length > 1;
    roster = groups.map((group) => (
      <section key={group.key} className="pl-group">
        {withHeadings && (
          <SectionHeading id={`pl-group-${group.key}`} title={group.title} count={group.players.length} />
        )}
        <ul
          className="pl-grid"
          aria-labelledby={withHeadings ? `pl-group-${group.key}` : undefined}
          aria-label={withHeadings ? undefined : "Players"}
        >
          {group.players.map(card)}
        </ul>
      </section>
    ));
  }

  return (
    <div className="pl-page">
      {header}
      {toolbar}
      <div className="pl-roster">{roster}</div>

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
