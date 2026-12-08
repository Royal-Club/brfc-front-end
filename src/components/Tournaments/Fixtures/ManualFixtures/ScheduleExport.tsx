import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "antd";
import { DownloadOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import { CLUB_NAME, PngPreviewModal, captureCard, fileSafe, nextPaint } from "../../Atoms/pngExport";
import { useGetFixturesQuery } from "../../../../state/features/fixtures/fixturesSlice";
import { useGetTournamentSummaryQuery } from "../../../../state/features/tournaments/tournamentsSlice";
import type { IFixture } from "../../../../state/features/fixtures/fixtureTypes";
import type { Player, Team } from "../../tournamentTypes";
import { sheetOrder } from "../../squadUtils";
import { MatchDateParts, formatMatchDate, getMatchDateParts } from "../../../../utils/matchTime";
import { KIT_DETAILS, Kit, inPlayOrder, kitsByMatch } from "../../../../utils/weeklySchedule";
import clubCrest from "../../../../assets/logo.png";
import glovesImg from "../../../../assets/red-gloves.png";

dayjs.extend(utc);

/*
 * The weekly session's schedule as one image for the group chat: the teams and their players, then
 * every match in order of play, its time on the club clock and the bibs each side wears. Fixtures
 * only: no scores and no table.
 *
 * It reuses the team sheet's card (tournament.css, .tsheet-*) and its preview dialog (pngExport).
 */

/** How the server writes dates (UTC, no offset), so getMatchDateParts reads an end time like a kick-off. */
const SERVER_FORMAT = "YYYY-MM-DDTHH:mm:ss";

interface ScheduleRow {
  id: number;
  start: string;
  /** Only when the match length is known: a guessed end time has no place on a shared image. */
  end?: string;
  home: string;
  away: string;
  kits?: { home: Kit; away: Kit };
}

interface Squad {
  teamId: number;
  teamName: string;
  /** In team-sheet order: keeper, then the captain, then by name. */
  players: Player[];
  matches: number;
}

interface ScheduleData {
  title: string;
  date: MatchDateParts | null;
  venue?: string;
  squads: Squad[];
  rows: ScheduleRow[];
  generatedAt: string;
}

const endOf = (f: IFixture) =>
  f.matchDurationMinutes
    ? dayjs.utc(f.matchDate).add(f.matchDurationMinutes, "minute").format(SERVER_FORMAT)
    : undefined;

interface ScheduleSource {
  fixtures: IFixture[];
  teams: Team[];
  title: string;
  tournamentVenue?: string;
}

const buildSchedule = ({ fixtures, teams, title, tournamentVenue }: ScheduleSource): ScheduleData => {
  const played = inPlayOrder(fixtures);
  const kits = kitsByMatch(played);
  const matchesOf = new Map<number, number>();
  played.forEach((f) =>
    [f.homeTeamId, f.awayTeamId].forEach((id) => matchesOf.set(id, (matchesOf.get(id) ?? 0) + 1))
  );
  return {
    title,
    date: getMatchDateParts(played[0]?.matchDate),
    venue: played.find((f) => f.venueName)?.venueName ?? tournamentVenue ?? undefined,
    // Only the teams playing in the session, in the order Team Building lists them.
    squads: teams
      .filter((t) => matchesOf.has(t.teamId))
      .map((t) => ({
        teamId: t.teamId,
        teamName: t.teamName,
        players: sheetOrder(t.players ?? []),
        matches: matchesOf.get(t.teamId) ?? 0,
      })),
    rows: played.map((f) => ({
      id: f.id,
      start: getMatchDateParts(f.matchDate)?.time ?? "",
      end: getMatchDateParts(endOf(f))?.time,
      home: f.homeTeamName,
      away: f.awayTeamName,
      kits: kits.get(f.id),
    })),
    generatedAt: formatMatchDate(new Date().toISOString()),
  };
};

// ─── The card ───────────────────────────────────────────────────────────────

/**
 * A bib in its colour. Inline SVG with the colour in its own attributes: html2canvas draws an SVG
 * as a separate image, without the page's CSS or `currentColor`.
 */
const Shirt: React.FC<{ kit: Kit; size?: number }> = ({ kit, size = 30 }) => (
  <svg
    className="ssheet-shirt"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    aria-hidden="true"
    focusable="false"
  >
    <path
      d="M8 3 L3.5 5 L1.5 9.5 L5 11 L6 10 V21 H18 V10 L19 11 L22.5 9.5 L20.5 5 L16 3 C15.4 4.6 13.9 5.6 12 5.6 C10.1 5.6 8.6 4.6 8 3 Z"
      fill={KIT_DETAILS[kit].color}
      stroke="#FFFFFF"
      strokeOpacity="0.4"
      strokeWidth="0.8"
      strokeLinejoin="round"
    />
  </svg>
);

const InfoCell: React.FC<{ label: string; value: string; wide?: boolean }> = ({ label, value, wide }) => (
  <div className={`tsheet-info__cell${wide ? " tsheet-info__cell--wide" : ""}`}>
    <div className="tsheet-info__label">{label}</div>
    <div className="tsheet-info__value">{value}</div>
  </div>
);

/** A team and its players, keeper and captain marked as on the team sheet. */
const SquadColumn: React.FC<{ squad: Squad }> = ({ squad }) => (
  <div className="ssheet-squad">
    <div className="ssheet-squad__name">{squad.teamName}</div>
    <div className="ssheet-squad__meta">
      {squad.players.length} {squad.players.length === 1 ? "player" : "players"} · {squad.matches}{" "}
      {squad.matches === 1 ? "match" : "matches"}
    </div>
    <div className="ssheet-squad__list">
      {squad.players.length ? (
        squad.players.map((p) => (
          <div className="ssheet-player" key={p.playerId}>
            <span className="ssheet-player__name">{p.playerName}</span>
            {p.isCaptain && <span className="tsheet-c ssheet-c">C</span>}
            {p.playingPosition === "GOALKEEPER" && <img className="ssheet-gloves" src={glovesImg} alt="" />}
          </div>
        ))
      ) : (
        <div className="ssheet-squad__empty">No players yet</div>
      )}
    </div>
  </div>
);

const ScheduleCard = React.forwardRef<HTMLDivElement, ScheduleData>(
  ({ title, date, venue, squads, rows, generatedAt }, ref) => {
    const first = rows[0];
    const last = rows[rows.length - 1];
    const hasKits = rows.some((r) => r.kits);
    const hasCaptain = squads.some((s) => s.players.some((p) => p.isCaptain));
    const hasKeeper = squads.some((s) => s.players.some((p) => p.playingPosition === "GOALKEEPER"));

    return (
      <div ref={ref} className="tsheet">
        <div className="tsheet-head">
          <div className="tsheet-crest">
            <img src={clubCrest} alt="" />
          </div>
          <div className="tsheet-head__text">
            <div className="tsheet-kicker">Match schedule</div>
            <div className="tsheet-title">{title}</div>
          </div>
          {date && (
            <div className="tsheet-date">
              <span className="tsheet-date__wd">{date.weekday}</span>
              <span className="tsheet-date__day">{date.day}</span>
              <span className="tsheet-date__mon">
                {date.month} {date.year}
              </span>
            </div>
          )}
        </div>

        <div className="tsheet-info">
          {first?.start && <InfoCell label="Kick-off" value={first.start} />}
          {last?.end && <InfoCell label="Ends" value={last.end} />}
          {venue && <InfoCell label="Venue" value={venue} wide />}
          <InfoCell label="Matches" value={String(rows.length)} />
        </div>

        {squads.length > 0 && (
          <>
            <div className="ssheet-section">
              <div className="ssheet-section__title">Teams</div>
            </div>
            {/* One column per team, up to four across (a weekly session has two to four). */}
            <div
              className="ssheet-squads"
              style={{ gridTemplateColumns: `repeat(${Math.min(squads.length, 4)}, minmax(0, 1fr))` }}
            >
              {squads.map((squad) => (
                <SquadColumn key={squad.teamId} squad={squad} />
              ))}
            </div>
          </>
        )}

        <div className="ssheet-section">
          <div className="ssheet-section__title">Matches</div>
          {/* The bib key sits by the matches it explains. */}
          {hasKits && (
            <div className="ssheet-key">
              {(Object.keys(KIT_DETAILS) as Kit[]).map((kit) => (
                <span className="ssheet-key__item" key={kit}>
                  <Shirt kit={kit} size={20} /> {KIT_DETAILS[kit].label} bibs
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="ssheet-list">
          {rows.map((row, i) => (
            <div className="ssheet-row" key={row.id}>
              <div className="ssheet-num">{i + 1}</div>
              <div className="ssheet-time">
                <div className="ssheet-time__start">{row.start}</div>
                {row.end && <div className="ssheet-time__end">to {row.end}</div>}
              </div>
              {/* Bibs either side of the VS, so they line up in two columns whatever the names. */}
              <div className="ssheet-match">
                <div className="ssheet-side ssheet-side--home">
                  <span className="ssheet-team">{row.home}</span>
                  {row.kits && <Shirt kit={row.kits.home} />}
                </div>
                <div className="ssheet-vs">VS</div>
                <div className="ssheet-side">
                  {row.kits && <Shirt kit={row.kits.away} />}
                  <span className="ssheet-team">{row.away}</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="tsheet-foot">
          <div className="tsheet-legend">
            {hasCaptain && (
              <span className="tsheet-legend__item">
                <span className="tsheet-c ssheet-c">C</span> Captain
              </span>
            )}
            {hasKeeper && (
              <span className="tsheet-legend__item">
                <img className="ssheet-gloves" src={glovesImg} alt="" /> Goalkeeper
              </span>
            )}
          </div>
          <div className="tsheet-foot__club">
            {CLUB_NAME} · Updated {generatedAt}
          </div>
        </div>
      </div>
    );
  }
);
ScheduleCard.displayName = "ScheduleCard";

// ─── Drawing ────────────────────────────────────────────────────────────────

interface DrawJob {
  schedule: ScheduleData;
  resolve: (png: Blob) => void;
  reject: (err: Error) => void;
}

/**
 * Draws a schedule off-screen and resolves with its PNG. Requests run one after another, and the
 * card is mounted only while it is being drawn. Render `portal` somewhere in the tree.
 */
const useScheduleDrawer = () => {
  const [job, setJob] = useState<DrawJob | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());

  const draw = useCallback((schedule: ScheduleData): Promise<Blob> => {
    const run = queue.current.then(
      () => new Promise<Blob>((resolve, reject) => setJob({ schedule, resolve, reject }))
    );
    queue.current = run.catch(() => undefined);
    return run;
  }, []);

  useEffect(() => {
    if (!job) return;
    (async () => {
      try {
        await nextPaint();
        await document.fonts?.ready;
        if (!cardRef.current) throw new Error("The schedule did not render.");
        job.resolve(await captureCard(cardRef.current, "The browser could not turn the schedule into an image."));
      } catch (e: any) {
        job.reject(e instanceof Error ? e : new Error("Could not build the schedule image."));
      } finally {
        setJob((current) => (current === job ? null : current));
      }
    })();
  }, [job]);

  const portal = job
    ? createPortal(
        <div className="tsheet-host" aria-hidden>
          <ScheduleCard ref={cardRef} {...job.schedule} />
        </div>,
        document.body
      )
    : null;

  return { draw, portal };
};

// ─── Button ─────────────────────────────────────────────────────────────────

/**
 * "Download schedule": opens the PNG preview of the session's matches, to download, copy or share.
 * Shows nothing until there is a match to put on it.
 */
interface ScheduleExportProps {
  tournamentId: number;
  /** The squads as Team Building shows them; the image lists those playing in the session. */
  teams: Team[];
}

export default function ScheduleExport({ tournamentId, teams }: ScheduleExportProps) {
  const { data: fixturesData } = useGetFixturesQuery({ tournamentId });
  const { data: summary } = useGetTournamentSummaryQuery({ tournamentId });
  const { draw, portal } = useScheduleDrawer();
  const [open, setOpen] = useState(false);

  const tournament = summary?.content?.[0];
  const title = tournament?.tournamentName?.trim() || "Weekly session";
  const fixtures = fixturesData?.content ?? [];

  // Read on open (or retry) only, as the dialog shows one finished image.
  const source: ScheduleSource = { fixtures, teams, title, tournamentVenue: tournament?.venueName };
  const latest = useRef(source);
  latest.current = source;
  const drawNow = useCallback(() => draw(buildSchedule(latest.current)), [draw]);

  if (inPlayOrder(fixtures).length === 0) return null;

  return (
    <>
      <Button
        type="link"
        size="small"
        icon={<DownloadOutlined />}
        style={{ paddingInline: 0 }}
        onClick={() => setOpen(true)}
      >
        Download schedule
      </Button>
      <PngPreviewModal
        open={open}
        onClose={() => setOpen(false)}
        title={`${title} schedule`}
        fileName={`${fileSafe(title)}-schedule.png`}
        drawingText="Drawing the schedule…"
        failureText="Could not build the schedule image."
        hint="Post it in the group chat. Changed a match? Close this and download again."
        draw={drawNow}
      />
      {portal}
    </>
  );
}
