import React, { useEffect, useState, useMemo } from "react";
import { Skeleton, Alert, Button, Row, Col, Pagination, Input, Select, Tooltip } from "antd";
import { useGetTournamentsQuery } from "../../state/features/tournaments/tournamentsSlice";
import { IoTournamentSingleSummaryType } from "../../state/features/tournaments/tournamentTypes";
import TournamentsActionDropdown from "./Atoms/TournamentsActionDropdown";
import { useNavigate } from "react-router-dom";
import CreateTournament from "./Atoms/CreateTournamentModal";
import { useSelector } from "react-redux";
import { selectLoginInfo } from "../../state/slices/loginInfoSlice";
import {
  ArrowRightOutlined,
  ClockCircleOutlined,
  EnvironmentOutlined,
  ReloadOutlined,
  SearchOutlined,
  SortAscendingOutlined,
  ThunderboltOutlined,
  TrophyOutlined,
} from "@ant-design/icons";
import { canManageTournaments } from "../../utils/roleUtils";
import { HeroStat, LiveCountdown, PageHero, StatusPill, getStatusStyle } from "../CommonAtoms/ClubUI";
import { formatRelativeDay, getMatchDateParts, serverTime } from "../../utils/matchTime";
import "./tournament.css";

type StatusFilter = "ALL" | "UPCOMING" | "ONGOING" | "CONCLUDED";

const statusGroup = (status?: string): StatusFilter | "OTHER" => {
  const s = (status || "").toUpperCase();
  if (s === "UPCOMING") return "UPCOMING";
  if (s === "ONGOING" || s === "ACTIVE") return "ONGOING";
  if (s === "CONCLUDED" || s === "COMPLETED") return "CONCLUDED";
  return "OTHER";
};

const FILTERS: { key: StatusFilter; label: string; color?: string }[] = [
  { key: "ALL", label: "All" },
  { key: "UPCOMING", label: "Upcoming", color: "#C6A15B" },
  { key: "ONGOING", label: "Live", color: "#43C46F" },
  { key: "CONCLUDED", label: "Concluded", color: "#8792A8" },
];

// ─── Card ────────────────────────────────────────────────────────────────────

interface TournamentCardProps {
  t: IoTournamentSingleSummaryType;
  onOpen: () => void;
  onAuction: () => void;
  onMenuClick: (e: any, record: IoTournamentSingleSummaryType) => void;
  index: number;
}

const TournamentCard: React.FC<TournamentCardProps> = ({ t, onOpen, onAuction, onMenuClick, index }) => {
  const inactive = !t.activeStatus;
  const openable = !inactive && Boolean(t.tournamentDate);
  const status = getStatusStyle(t.tournamentStatus);
  const date = getMatchDateParts(t.tournamentDate);
  const group = statusGroup(t.tournamentStatus);
  const relative = formatRelativeDay(t.tournamentDate);

  return (
    <div
      className={`tg-card club-rise${openable ? " tg-card--link" : ""}${inactive ? " tg-card--inactive" : ""}`}
      style={{ animationDelay: `${Math.min(index, 11) * 35}ms`, ["--tg-accent" as any]: inactive ? "#555b66" : status.color }}
      role={openable ? "link" : undefined}
      tabIndex={openable ? 0 : undefined}
      aria-label={openable ? `Open ${t.name}` : undefined}
      onClick={() => openable && onOpen()}
      onKeyDown={(e) => {
        if (openable && (e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) {
          e.preventDefault();
          onOpen();
        }
      }}
    >
      <div className="tg-card__accent" />

      <div className="tg-card__body">
        {/* Row 1: status + menu */}
        <div className="tg-card__top">
          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
            <StatusPill status={t.tournamentStatus} />
            {t.auctionMode && (
              <span className="tg-chip">
                <ThunderboltOutlined /> Auction
              </span>
            )}
            {inactive && <span className="tg-chip">Inactive</span>}
          </div>
          {t.tournamentDate && (
            // Clicks inside the menu (and the modals it opens, which bubble through the portal)
            // must not also open the tournament.
            <div className="tg-card__menu" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
              <TournamentsActionDropdown record={t} onMenuClick={onMenuClick} tournamentId={t.id} />
            </div>
          )}
        </div>

        {/* Row 2: date tile + name/details */}
        <div className="tg-card__main">
          <div className="tg-date" aria-hidden={!date}>
            <span className="tg-date__month">{date?.month ?? "—"}</span>
            <span className="tg-date__day">{date?.day ?? "--"}</span>
            <span className="tg-date__weekday">{date?.weekday ?? ""}</span>
          </div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="tg-card__name" title={t.name}>
              {t.name}
            </div>
            <div className="tg-card__meta">
              <span>
                <ClockCircleOutlined />
                {date ? `${date.time} · ${date.year}` : "Date not set"}
              </span>
              <span title={t.venueName}>
                <EnvironmentOutlined />
                <span className="tg-ellipsis">{t.venueName || "Venue not set"}</span>
              </span>
            </div>
          </div>
        </div>

        {/* Row 3: footer */}
        <div className="tg-card__footer">
          <span className={`tg-when tg-when--${group.toLowerCase()}`}>
            {group === "ONGOING" ? "Happening now" : relative || "—"}
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            {t.auctionMode && !inactive && (
              <Button
                size="small"
                icon={<ThunderboltOutlined />}
                className="tg-auction-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  onAuction();
                }}
              >
                Auction
              </Button>
            )}
            {openable && (
              <span className="tg-open">
                Open <ArrowRightOutlined />
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

// ─── Page ────────────────────────────────────────────────────────────────────

const TournamentsPage: React.FC = () => {
  const loginInfo = useSelector(selectLoginInfo);
  const canManage = canManageTournaments(loginInfo.roles);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(24);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [searchText, setSearchText] = useState("");
  const [sortDirection, setSortDirection] = useState<"ASC" | "DESC">("DESC");

  const navigate = useNavigate();

  const { data: tournamentSummaries, isLoading, isFetching, isError, refetch } = useGetTournamentsQuery({
    offSet: currentPage - 1,
    pageSize,
    sortedBy: "tournamentDate",
    sortDirection,
  });

  useEffect(() => { refetch(); }, [currentPage, pageSize, sortDirection, refetch]);

  const openTournament = (id: number) => navigate(`/tournaments/join-tournament/${id}`);

  const handleMenuClick = (e: any, record: IoTournamentSingleSummaryType) => {
    if (e.key === "join") {
      navigate(`/tournaments/join-tournament/${record.id}`);
    } else if (e.key === "auction-register") {
      navigate(`/auction/register/${record.id}`);
    } else if (e.key === "auction-live") {
      navigate(`/auction/live/${record.id}`);
    } else if (e.key === "team-building" || e.key === "fixtures") {
      navigate(`/tournaments/team-building/${record.id}`);
    } else if (e.type === "click" && record.activeStatus) {
      navigate(`/tournaments/join-tournament/${record.id}`);
    }
  };

  const all = useMemo(() => tournamentSummaries?.content?.tournaments ?? [], [tournamentSummaries]);

  const counts = useMemo(() => {
    const c: Record<StatusFilter, number> = { ALL: all.length, UPCOMING: 0, ONGOING: 0, CONCLUDED: 0 };
    all.forEach((t) => {
      const g = statusGroup(t.tournamentStatus);
      if (g !== "OTHER" && g !== "ALL") c[g] += 1;
    });
    return c;
  }, [all]);

  const filteredTournaments = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return all.filter((t) => {
      const matchStatus = statusFilter === "ALL" || statusGroup(t.tournamentStatus) === statusFilter;
      const matchSearch =
        !q || t.name.toLowerCase().includes(q) || (t.venueName || "").toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  }, [all, statusFilter, searchText]);

  // The soonest active tournament still to kick off, for the hero spotlight.
  const nextUp = useMemo(() => {
    const now = Date.now();
    return all
      .filter((t) => t.activeStatus && statusGroup(t.tournamentStatus) === "UPCOMING" && serverTime(t.tournamentDate) > now)
      .sort((a, b) => serverTime(a.tournamentDate) - serverTime(b.tournamentDate))[0];
  }, [all]);

  const totalCount = tournamentSummaries?.content?.totalCount ?? 0;

  // ─── Hero ─────────────────────────────────────────────────────────────────
  // Two rows: the title with the next kick-off, then the status filters beside search and actions.
  const hero = (
    <PageHero
      className="tg-hero"
      icon={<TrophyOutlined />}
      title="Tournaments"
      subtitle={isLoading ? "Loading…" : `${totalCount} tournament${totalCount === 1 ? "" : "s"} on record`}
      aside={
        nextUp ? (
          <div className="tg-nextup">
            <div className="tg-nextup__text">
              <div className="club-hero__aside-label">Next kick-off</div>
              <div className="tg-nextup__name" title={nextUp.name}>
                {nextUp.name}
              </div>
            </div>
            <LiveCountdown compact target={serverTime(nextUp.tournamentDate)} />
            <Button type="primary" size="small" onClick={() => openTournament(nextUp.id)}>
              RSVP now <ArrowRightOutlined />
            </Button>
          </div>
        ) : undefined
      }
      toolbar={
        !isLoading && !isError
          ? FILTERS.map((f) => (
              <HeroStat
                key={f.key}
                label={f.label}
                value={counts[f.key]}
                color={f.color}
                active={statusFilter === f.key}
                title={f.key === "ALL" ? "Show every tournament on this page" : `Show ${f.label.toLowerCase()} tournaments on this page`}
                onClick={() => setStatusFilter(f.key)}
              />
            ))
          : undefined
      }
      actions={
        <>
          <Input
            className="tg-search"
            placeholder="Search by name or venue…"
            prefix={<SearchOutlined />}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            allowClear
          />
          <Select
            className="tg-sort"
            value={sortDirection}
            onChange={(v) => { setSortDirection(v); setCurrentPage(1); }}
            suffixIcon={<SortAscendingOutlined />}
            options={[
              { value: "DESC", label: "Newest first" },
              { value: "ASC", label: "Oldest first" },
            ]}
          />
          <Tooltip title="Refresh">
            <Button
              aria-label="Refresh"
              icon={<ReloadOutlined spin={isFetching && !isLoading} />}
              onClick={() => refetch()}
            />
          </Tooltip>
          {canManage && <CreateTournament />}
        </>
      }
    />
  );

  // ─── Loading ──────────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="tg-page">
        {hero}
        <div className="tg-grid">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="tg-card" style={{ padding: 18 }}>
              <Skeleton active avatar={{ shape: "square", size: 56 }} paragraph={{ rows: 2 }} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  // ─── Error ────────────────────────────────────────────────────────────────
  if (isError || !tournamentSummaries) {
    return (
      <div className="tg-page">
        {hero}
        <Alert
          type="error"
          showIcon
          message="Couldn't load tournaments"
          description="The server didn't respond. Check your connection and try again."
          action={<Button onClick={() => refetch()}>Try again</Button>}
        />
      </div>
    );
  }

  // ─── Main ─────────────────────────────────────────────────────────────────
  return (
    <div className="tg-page">
      {hero}

      {filteredTournaments.length === 0 ? (
        <div className="tg-empty club-rise">
          <TrophyOutlined className="tg-empty__icon" />
          <div className="tg-empty__title">
            {searchText || statusFilter !== "ALL" ? "No tournaments match these filters" : "No tournaments yet"}
          </div>
          <div className="tg-empty__text">
            {searchText || statusFilter !== "ALL"
              ? "Try a different search, or clear the filters to see everything on this page."
              : canManage
                ? "Create the first one to start collecting RSVPs."
                : "Tournaments will appear here once a coordinator schedules one."}
          </div>
          {(searchText || statusFilter !== "ALL") && (
            <Button onClick={() => { setSearchText(""); setStatusFilter("ALL"); }}>Clear filters</Button>
          )}
        </div>
      ) : (
        <div className="tg-grid">
          {filteredTournaments.map((t, i) => (
            <TournamentCard
              key={t.id}
              t={t}
              index={i}
              onOpen={() => openTournament(t.id)}
              onAuction={() => navigate(`/auction/register/${t.id}`)}
              onMenuClick={handleMenuClick}
            />
          ))}
        </div>
      )}

      {/* Pagination */}
      <Row justify="end">
        <Col>
          <Pagination
            current={currentPage}
            pageSize={pageSize}
            total={totalCount}
            onChange={(page, size) => {
              setCurrentPage(page);
              if (size && size !== pageSize) setPageSize(size);
            }}
            showSizeChanger
            pageSizeOptions={["12", "24", "48"]}
            showTotal={(total, range) => `${range[0]}–${range[1]} of ${total}`}
          />
        </Col>
      </Row>
    </div>
  );
};

export default TournamentsPage;
