import {
  Alert,
  Button,
  Drawer,
  Empty,
  Grid,
  Input,
  Select,
  Skeleton,
  Tooltip,
  theme,
} from "antd";
import React, { useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import {
  AimOutlined,
  CalendarOutlined,
  CrownOutlined,
  DownOutlined,
  HistoryOutlined,
  InfoCircleOutlined,
  ReloadOutlined,
  SearchOutlined,
  SortAscendingOutlined,
} from "@ant-design/icons";
import { useGetGoalKeeperPriorityQueueQuery } from "../../../state/features/tournaments/tournamentsSlice";
import {
  GoalKeeperCategoryType,
  GoalKeeperPriorityPlayerType,
} from "../../../state/features/tournaments/tournamentTypes";
import { selectLoginInfo } from "../../../state/slices/loginInfoSlice";
import { HeroStat } from "../../CommonAtoms/ClubUI";
import { formatMatchDate, formatRelativeDay, getMatchDateParts } from "../../../utils/matchTime";
// Styles: ./GoalKeeperPriorityDrawer.css, loaded once in index.tsx.

// ─── Tiers ──────────────────────────────────────────────────────────────────
// Mirrors GoalKeeperQueueTier on the server: bands are applied before any ranking, so nobody is
// lifted out of one by how much they are owed.

const TIER_ORDER: GoalKeeperCategoryType[] = ["ELIGIBLE", "COOLDOWN", "EXEMPT"];

const TIER_META: Record<
  GoalKeeperCategoryType,
  { label: string; color: string; hint: string }
> = {
  ELIGIBLE: {
    label: "Eligible",
    color: "#43C46F",
    hint: "In the running — ranked by how much goalkeeping they're owed, most due first",
  },
  COOLDOWN: {
    label: "Resting",
    color: "#F5B841",
    hint: "Kept goal recently, or their last game was in goal — held back, but still building up their share",
  },
  EXEMPT: {
    label: "Not in rotation",
    color: "#8792A8",
    hint: "Opted out of goalkeeping — shown for completeness, not ranked",
  },
};

/** Gold, silver and bronze for the three players next in goal. */
const MEDALS = ["#E2C275", "#C9D1DE", "#D3925B"];

type TierFilter = "ALL" | GoalKeeperCategoryType;
type SortKey = "priority" | "owed" | "served" | "attended" | "name";

const SORTS: { value: SortKey; label: string }[] = [
  { value: "priority", label: "Queue order" },
  { value: "owed", label: "Most owed" },
  { value: "served", label: "Fewest turns served" },
  { value: "attended", label: "Most games attended" },
  { value: "name", label: "Name (A–Z)" },
];

// ─── Formatting ─────────────────────────────────────────────────────────────

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The ledger dates arrive as dd-MM-yy ("15-11-25"); show them as "15 Nov '25". */
const prettyDmy = (s?: string | null) => {
  if (!s) return null;
  const m = /^(\d{1,2})-(\d{1,2})-(\d{2})$/.exec(s);
  return m ? `${Number(m[1])} ${MONTHS[Number(m[2]) - 1] ?? m[2]} '${m[3]}` : s;
};

const prettyServerDate = (raw?: string | null) => {
  const p = getMatchDateParts(raw);
  return p ? `${Number(p.day)} ${p.month} '${p.year.slice(2)}` : null;
};

const num = (n?: number | null) => (typeof n === "number" && Number.isFinite(n) ? n : 0);
const fmt2 = (n?: number | null) => num(n).toFixed(2);
const signed = (n?: number | null) => (num(n) > 0 ? `+${fmt2(n)}` : fmt2(n));

const ledgerSentence = (p: GoalKeeperPriorityPlayerType) => {
  const debt = num(p.goalKeeperDebt);
  const verdict =
    debt > 0
      ? `owed ${fmt2(debt)} of a turn in goal`
      : debt < 0
        ? `${fmt2(Math.abs(debt))} ahead of their share`
        : "exactly level with their share";
  return `Turned up ${num(p.attendedTournaments)} times — that works out at ${fmt2(p.accruedObligation)} turns in goal. They've served ${num(p.goalKeeperStints)}, so they're ${verdict}.`;
};

// ─── Small pieces ───────────────────────────────────────────────────────────

const TierPill: React.FC<{ category: GoalKeeperCategoryType; cooldownRemaining?: number | null }> = ({
  category,
  cooldownRemaining,
}) => {
  const meta = TIER_META[category];
  if (!meta) return null;
  const label =
    category === "COOLDOWN" && cooldownRemaining
      ? `Resting · back in ${cooldownRemaining}`
      : meta.label;
  return (
    <Tooltip
      title={
        category === "COOLDOWN" && cooldownRemaining
          ? `${meta.hint}. Rejoins the ranking after ${cooldownRemaining} more tournament${cooldownRemaining === 1 ? "" : "s"}.`
          : meta.hint
      }
    >
      <span
        className="gkq-pill"
        style={{ color: meta.color, background: `${meta.color}1A`, borderColor: `${meta.color}55` }}
      >
        <span className="gkq-pill__dot" />
        {label}
      </span>
    </Tooltip>
  );
};

/** Diverging bar: gold to the right for a turn owed, grey to the left for being ahead. */
const DebtBar: React.FC<{ debt: number; maxAbs: number; dim?: boolean }> = ({ debt, maxAbs, dim }) => {
  const half = Math.min(50, (Math.abs(debt) / maxAbs) * 50);
  const owed = debt > 0;
  return (
    <div className={`gkq-debt${dim ? " gkq-debt--dim" : ""}`}>
      <div className="gkq-debt__track">
        <span className="gkq-debt__axis" />
        {debt !== 0 && (
          <span
            className={`gkq-debt__fill ${owed ? "is-owed" : "is-ahead"}`}
            style={owed ? { left: "50%", width: `${half}%` } : { right: "50%", width: `${half}%` }}
          />
        )}
      </div>
      <span className={`gkq-debt__value ${owed ? "is-owed" : "is-ahead"}`}>{signed(debt)}</span>
    </div>
  );
};

/** "Attended 12 → share 1.85 − served 1 = owed +0.85", the sum behind each ranking. */
const LedgerEquation: React.FC<{ p: GoalKeeperPriorityPlayerType }> = ({ p }) => {
  const debt = num(p.goalKeeperDebt);
  return (
    <div className="gkq-eq">
      <div className="gkq-eq__term">
        <span className="gkq-eq__value">{num(p.attendedTournaments)}</span>
        <span className="gkq-eq__label">Attended</span>
      </div>
      <span className="gkq-eq__op">→</span>
      <div className="gkq-eq__term">
        <span className="gkq-eq__value">{fmt2(p.accruedObligation)}</span>
        <span className="gkq-eq__label">Fair share</span>
      </div>
      <span className="gkq-eq__op">−</span>
      <div className="gkq-eq__term">
        <span className="gkq-eq__value">{num(p.goalKeeperStints)}</span>
        <span className="gkq-eq__label">Served</span>
      </div>
      <span className="gkq-eq__op">=</span>
      <div className={`gkq-eq__term gkq-eq__term--result ${debt > 0 ? "is-owed" : "is-ahead"}`}>
        <span className="gkq-eq__value">{signed(debt)}</span>
        <span className="gkq-eq__label">{debt > 0 ? "Owed" : debt < 0 ? "Ahead" : "Level"}</span>
      </div>
    </div>
  );
};

// ─── Drawer ─────────────────────────────────────────────────────────────────

export default function GoalKeeperPriorityDrawer({
  tournamentId,
  renderTrigger,
}: {
  tournamentId: number;
  /** Draws the opener in place of the standard button, e.g. as a link in the matchday bar. */
  renderTrigger?: (openDrawer: () => void) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const openDrawer = () => setOpen(true);
  const [searchText, setSearchText] = useState("");
  const [tierFilter, setTierFilter] = useState<TierFilter>("ALL");
  const [sortBy, setSortBy] = useState<SortKey>("priority");
  const [expanded, setExpanded] = useState<number | null>(null);
  const [showHowItWorks, setShowHowItWorks] = useState(false);
  const rowRefs = useRef<Record<number, HTMLDivElement | null>>({});

  const screens = Grid.useBreakpoint();
  const isMobile = !screens.md;
  const { token } = theme.useToken();
  const loginInfo = useSelector(selectLoginInfo);
  const myId = Number(loginInfo.userId);

  const { data, isFetching, isLoading, isError, refetch } = useGetGoalKeeperPriorityQueueQuery(
    { tournamentId },
    { skip: !open, refetchOnMountOrArgChange: true }
  );

  const content = data?.content;
  const queue = useMemo(() => content?.goalKeeperPriorityQueue ?? [], [content]);
  const coverage = content?.ledgerCoverage;
  const cooldownTournaments = content?.cooldownTournaments ?? 2;

  const counts = useMemo(() => {
    const c: Record<TierFilter, number> = { ALL: queue.length, ELIGIBLE: 0, COOLDOWN: 0, EXEMPT: 0 };
    queue.forEach((p) => {
      if (c[p.category] !== undefined) c[p.category] += 1;
    });
    return c;
  }, [queue]);

  const neverKept = useMemo(
    () => queue.filter((p) => p.category !== "EXEMPT" && num(p.goalKeeperStints) === 0).length,
    [queue]
  );

  const maxAbsDebt = useMemo(
    () => Math.max(1, ...queue.map((p) => Math.abs(num(p.goalKeeperDebt)))),
    [queue]
  );

  // The three eligible players owed the most wear gold, silver and bronze ranks in the list.
  const medalById = useMemo(() => {
    const top = queue
      .filter((p) => p.category === "ELIGIBLE")
      .sort((a, b) => a.priority - b.priority)
      .slice(0, MEDALS.length);
    return new Map(top.map((p, i) => [p.playerId, MEDALS[i]]));
  }, [queue]);

  const me = queue.find((p) => p.playerId === myId);

  const visible = useMemo(() => {
    const text = searchText.trim().toLowerCase();
    const rows = queue.filter((p) => {
      const matchTier = tierFilter === "ALL" || p.category === tierFilter;
      const matchText =
        !text ||
        p.playerName.toLowerCase().includes(text) ||
        (p.employeeId ?? "").toLowerCase().includes(text);
      return matchTier && matchText;
    });
    const sorted = [...rows];
    switch (sortBy) {
      case "owed":
        sorted.sort((a, b) => num(b.goalKeeperDebt) - num(a.goalKeeperDebt) || a.priority - b.priority);
        break;
      case "served":
        sorted.sort((a, b) => num(a.goalKeeperStints) - num(b.goalKeeperStints) || a.priority - b.priority);
        break;
      case "attended":
        sorted.sort((a, b) => num(b.attendedTournaments) - num(a.attendedTournaments) || a.priority - b.priority);
        break;
      case "name":
        sorted.sort((a, b) => a.playerName.localeCompare(b.playerName));
        break;
      default:
        sorted.sort((a, b) => a.priority - b.priority);
    }
    return sorted;
  }, [queue, tierFilter, searchText, sortBy]);

  // In queue order the tiers read as bands, so they get headers; any other sort is a flat list.
  const groups = useMemo(() => {
    if (sortBy !== "priority") return [{ tier: null as GoalKeeperCategoryType | null, rows: visible }];
    return TIER_ORDER.map((tier) => ({ tier, rows: visible.filter((p) => p.category === tier) })).filter(
      (g) => g.rows.length > 0
    );
  }, [visible, sortBy]);

  /** Opens a player's row and scrolls to it, clearing filters first so the row is in the list. */
  const focusPlayer = (playerId: number) => {
    setSearchText("");
    setTierFilter("ALL");
    setExpanded(playerId);
    window.setTimeout(() => {
      rowRefs.current[playerId]?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
  };

  const filtersActive = Boolean(searchText) || tierFilter !== "ALL";

  // ─── Row ──────────────────────────────────────────────────────────────────
  const renderRow = (p: GoalKeeperPriorityPlayerType) => {
    const isMe = p.playerId === myId;
    const isOpen = expanded === p.playerId;
    const tierColor = TIER_META[p.category]?.color ?? "#8792A8";
    const exempt = p.category === "EXEMPT";
    const lastGk = prettyServerDate(p.lastGoalKeeperDate);
    const lastGkRelative = p.lastGoalKeeperDate ? formatRelativeDay(p.lastGoalKeeperDate) : null;
    const history = p.playAsGkDates ?? [];
    const medal = medalById.get(p.playerId);

    return (
      <div
        key={p.playerId}
        ref={(el) => {
          rowRefs.current[p.playerId] = el;
        }}
        className={`gkq-row${isOpen ? " is-open" : ""}${isMe ? " is-me" : ""}${exempt ? " is-exempt" : ""}`}
        style={{
          borderColor: isMe ? "#C6A15B" : token.colorBorderSecondary,
          background: isMe ? "rgba(198, 161, 91, 0.08)" : token.colorBgContainer,
        }}
      >
        <div
          className="gkq-row__main"
          role="button"
          tabIndex={0}
          aria-expanded={isOpen}
          onClick={() => setExpanded(isOpen ? null : p.playerId)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setExpanded(isOpen ? null : p.playerId);
            }
          }}
        >
          <div className="gkq-cell gkq-cell--rank">
            <span
              className={`gkq-rank${medal ? " gkq-rank--medal" : ""}`}
              title={medal ? "Next in goal" : undefined}
              style={
                medal
                  ? { color: "#0E1830", borderColor: medal, background: medal }
                  : {
                      color: exempt ? token.colorTextTertiary : tierColor,
                      borderColor: exempt ? token.colorBorder : `${tierColor}66`,
                      background: exempt ? "transparent" : `${tierColor}14`,
                    }
              }
            >
              {exempt ? "—" : p.priority}
            </span>
          </div>

          <div className="gkq-cell gkq-cell--player">
            <div style={{ minWidth: 0 }}>
              <div className="gkq-name" style={{ color: token.colorText }}>
                <span className="gkq-ellipsis">{p.playerName}</span>
                {isMe && <span className="gkq-me">You</span>}
              </div>
              <div className="gkq-sub" style={{ color: token.colorTextTertiary }}>
                {p.employeeId && <span>ID {p.employeeId}</span>}
                <TierPill category={p.category} cooldownRemaining={p.cooldownRemaining} />
              </div>
            </div>
          </div>

          <div className="gkq-cell gkq-cell--owed">
            {/* On touch screens a tap expands the row, which already spells this out. */}
            <Tooltip title={isMobile ? undefined : ledgerSentence(p)}>
              <div style={{ width: "100%" }}>
                <DebtBar debt={num(p.goalKeeperDebt)} maxAbs={maxAbsDebt} dim={exempt} />
              </div>
            </Tooltip>
          </div>

          <div className="gkq-cell gkq-cell--stat gkq-cell--served" data-label="Served">
            {num(p.goalKeeperStints) === 0 && !exempt ? (
              <Tooltip title="Has never kept goal">
                <span className="gkq-never">Never</span>
              </Tooltip>
            ) : (
              <span className="gkq-num" style={{ color: token.colorText }}>{num(p.goalKeeperStints)}</span>
            )}
          </div>

          <div className="gkq-cell gkq-cell--stat gkq-cell--attended" data-label="Attended">
            <span className="gkq-num" style={{ color: token.colorText }}>{num(p.attendedTournaments)}</span>
          </div>

          <div className="gkq-cell gkq-cell--last" data-label="Last in goal">
            {lastGk ? (
              <Tooltip title={lastGk}>
                <span style={{ color: token.colorText }}>{lastGkRelative}</span>
              </Tooltip>
            ) : (
              <span style={{ color: token.colorTextTertiary }}>Never</span>
            )}
          </div>

          <div className="gkq-cell gkq-cell--chev">
            <DownOutlined className="gkq-chev" style={{ color: token.colorTextTertiary }} />
          </div>
        </div>

        {isOpen && (
          <div className="gkq-detail" style={{ borderTopColor: token.colorBorderSecondary }}>
            <div className="gkq-detail__block">
              <div className="gkq-detail__title" style={{ color: token.colorTextSecondary }}>
                How the number is worked out
              </div>
              <LedgerEquation p={p} />
              <div className="gkq-detail__note" style={{ color: token.colorTextSecondary }}>
                {ledgerSentence(p)}
              </div>
            </div>
            <div className="gkq-detail__block">
              <div className="gkq-detail__title" style={{ color: token.colorTextSecondary }}>
                <HistoryOutlined /> Goalkeeping history
                <span className="gkq-detail__count">{history.length}</span>
              </div>
              {history.length > 0 ? (
                <div className="gkq-history">
                  {history.map((d, i) => (
                    <span
                      key={`${d}-${i}`}
                      className="gkq-history__chip"
                      style={{ borderColor: token.colorBorder, color: token.colorText }}
                    >
                      {prettyDmy(d)}
                    </span>
                  ))}
                </div>
              ) : (
                <div className="gkq-detail__note" style={{ color: token.colorTextTertiary }}>
                  No turns in goal on record.
                </div>
              )}
              <div className="gkq-facts" style={{ color: token.colorTextSecondary }}>
                <span>
                  <CalendarOutlined /> Last played{" "}
                  <b style={{ color: token.colorText }}>{prettyDmy(p.lastPlayedTournamentDate) ?? "—"}</b>
                </span>
                <span>
                  Turns up to{" "}
                  <b style={{ color: token.colorText }}>{Math.round(num(p.participationFrequency))}%</b> of
                  tournaments
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {renderTrigger ? (
        renderTrigger(openDrawer)
      ) : (
        <Button
          onClick={openDrawer}
          icon={<CrownOutlined />}
          style={{ display: "flex", alignItems: "center", justifyContent: "center" }}
        >
          GK Priority
        </Button>
      )}

      <Drawer
        title={
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <CrownOutlined style={{ color: "#C6A15B" }} /> Goalkeeper Priority Queue
          </span>
        }
        extra={
          <Tooltip title="Refresh">
            <Button
              type="text"
              aria-label="Refresh"
              icon={<ReloadOutlined spin={isFetching && !isLoading} />}
              onClick={() => refetch()}
            />
          </Tooltip>
        }
        onClose={() => setOpen(false)}
        open={open}
        placement={isMobile ? "bottom" : "right"}
        width={isMobile ? undefined : "min(1120px, 100vw)"}
        height={isMobile ? "94vh" : undefined}
        className="slimScroll gkq-drawer"
        styles={{ body: { padding: isMobile ? 12 : 20 } }}
        destroyOnClose
      >
        {isLoading ? (
          <div className="gkq-stack">
            <div className="club-hero" style={{ padding: 20 }}>
              <Skeleton active paragraph={{ rows: 3 }} />
            </div>
            <Skeleton active paragraph={{ rows: 8 }} />
          </div>
        ) : isError ? (
          <Alert
            type="error"
            showIcon
            message="Couldn't load the goalkeeper queue"
            description="The server didn't respond. Check your connection and try again."
            action={<Button onClick={() => refetch()}>Try again</Button>}
          />
        ) : (
          <div className="gkq-stack">
            {/* ── Header band ───────────────────────────────────────────── */}
            <section className="club-hero gkq-hero">
              <div className="club-hero__top">
                <div style={{ minWidth: 0, flex: "1 1 320px" }}>
                  <div className="club-hero__kicker">Who keeps goal next</div>
                  <h2 className="club-hero__title" style={{ fontSize: isMobile ? 18 : 20 }}>
                    {content?.tournamentName || "This tournament"}
                  </h2>
                  <div className="club-hero__meta">
                    {content?.tournamentDate && (
                      <span className="club-hero__meta-item">
                        <CalendarOutlined /> {formatMatchDate(content.tournamentDate)}
                      </span>
                    )}
                    <span className="club-hero__meta-item">
                      <HistoryOutlined /> Rest window: last {cooldownTournaments} tournament
                      {cooldownTournaments === 1 ? "" : "s"}
                    </span>
                  </div>
                </div>

                {me && (
                  <div className="gkq-mine">
                    <div className="gkq-mine__spot">
                      <span className="club-hero__aside-label">Your spot</span>
                      <span className="gkq-mine__rank">
                        {me.category === "EXEMPT" ? "—" : `#${me.priority}`}
                      </span>
                    </div>
                    <div className="gkq-mine__info">
                      <TierPill category={me.category} cooldownRemaining={me.cooldownRemaining} />
                      <div className="gkq-mine__owed">
                        {num(me.goalKeeperDebt) > 0
                          ? `Owed ${fmt2(me.goalKeeperDebt)} of a turn`
                          : `${fmt2(Math.abs(num(me.goalKeeperDebt)))} ahead of your share`}
                      </div>
                    </div>
                    <Button size="small" icon={<AimOutlined />} onClick={() => focusPlayer(me.playerId)}>
                      Show me
                    </Button>
                  </div>
                )}
              </div>

              <div className="club-hero__stats">
                <HeroStat
                  label="All"
                  value={counts.ALL}
                  active={tierFilter === "ALL"}
                  onClick={() => setTierFilter("ALL")}
                  title="Everyone confirmed for this tournament"
                />
                {TIER_ORDER.map((tier) => (
                  <HeroStat
                    key={tier}
                    label={TIER_META[tier].label}
                    value={counts[tier]}
                    color={TIER_META[tier].color}
                    active={tierFilter === tier}
                    onClick={() => setTierFilter(tierFilter === tier ? "ALL" : tier)}
                    title={TIER_META[tier].hint}
                  />
                ))}
                <HeroStat
                  label="Never in goal"
                  value={neverKept}
                  color="#8FB3FF"
                  title="In the rotation and yet to keep goal"
                />
              </div>
            </section>

            {/* ── Toolbar ───────────────────────────────────────────────── */}
            <div className="gkq-toolbar">
              <Input
                placeholder="Search by name or ID…"
                prefix={<SearchOutlined />}
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                allowClear
                style={{ width: isMobile ? "100%" : 260 }}
              />
              <Select
                value={sortBy}
                onChange={setSortBy}
                options={SORTS}
                suffixIcon={<SortAscendingOutlined />}
                style={{ width: isMobile ? "100%" : 200 }}
              />
              <Button
                type="link"
                icon={<InfoCircleOutlined />}
                onClick={() => setShowHowItWorks((v) => !v)}
                style={{ paddingInline: 4 }}
              >
                {showHowItWorks ? "Hide explanation" : "How is this ranked?"}
              </Button>
            </div>

            {showHowItWorks && (
              <div
                className="gkq-explainer club-rise"
                style={{ background: token.colorFillQuaternary, borderColor: token.colorBorderSecondary }}
              >
                <p style={{ color: token.colorTextSecondary }}>
                  Every tournament&apos;s goalkeeping is shared between the people who turned up for it, so each
                  appearance builds up a small <b style={{ color: token.colorText }}>fair share</b> of turns in goal,
                  and each turn actually served pays one off. What&apos;s left is{" "}
                  <b style={{ color: token.colorText }}>owed</b>, and #1 is owed the most. Anyone who kept goal in
                  the last {cooldownTournaments} tournaments — or whose last game was in goal — rests, however much
                  they&apos;re owed.
                </p>
                {coverage && coverage.tournamentsEstimated > 0 && (
                  <p style={{ color: token.colorTextSecondary }}>
                    {coverage.tournamentsEstimated} of {coverage.tournamentsConsidered} past tournaments have no
                    goalkeeper recorded, so the share from those is estimated and the numbers are approximate for
                    anyone who played in them. Entering the missing keepers will settle it.
                  </p>
                )}
                <div className="gkq-legend">
                  {TIER_ORDER.map((tier) => (
                    <div key={tier} className="gkq-legend__item" style={{ color: token.colorTextSecondary }}>
                      <TierPill category={tier} />
                      <span>{TIER_META[tier].hint}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* ── Queue ─────────────────────────────────────────────────── */}
            {visible.length === 0 ? (
              <Empty
                description={
                  queue.length === 0
                    ? "Nobody has confirmed for this tournament yet."
                    : "No players match these filters."
                }
              >
                {filtersActive && queue.length > 0 && (
                  <Button
                    onClick={() => {
                      setSearchText("");
                      setTierFilter("ALL");
                    }}
                  >
                    Clear filters
                  </Button>
                )}
              </Empty>
            ) : (
              <section className="gkq-list">
                {!isMobile && (
                  <div className="gkq-head" style={{ color: token.colorTextTertiary }}>
                    <span>#</span>
                    <span>Player</span>
                    <span>
                      Owed{" "}
                      <Tooltip title="Fair share of turns in goal minus turns served. Right of the line is owed a turn; left is ahead.">
                        <InfoCircleOutlined />
                      </Tooltip>
                    </span>
                    <span style={{ textAlign: "center" }}>Served</span>
                    <span style={{ textAlign: "center" }}>Attended</span>
                    <span>Last in goal</span>
                    <span />
                  </div>
                )}
                {groups.map((g) => (
                  <div key={g.tier ?? "all"} className="gkq-group">
                    {g.tier && (
                      <div className="gkq-group__head">
                        <TierPill category={g.tier} />
                        <span style={{ color: token.colorTextTertiary }}>
                          {g.rows.length} player{g.rows.length === 1 ? "" : "s"}
                        </span>
                      </div>
                    )}
                    {g.rows.map(renderRow)}
                  </div>
                ))}
              </section>
            )}
          </div>
        )}
      </Drawer>
    </>
  );
}
