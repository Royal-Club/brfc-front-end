import React, { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "antd";
import { PictureOutlined } from "@ant-design/icons";
import { CLUB_NAME, PngPreviewModal, blobToDataUrl, captureCard, fileSafe, nextPaint } from "./pngExport";
import type { Team } from "../tournamentTypes";
import { initialsOf, matchPosition, sheetOrder, teamColor } from "../squadUtils";
import { positionCode, positionGroup, positionLabel } from "../../../utils/playerStatsUtils";
import { toAbsolutePlayerPhotoUrl } from "../../../utils/playerPhotoUtils";
import { formatMatchDate, getMatchDateParts } from "../../../utils/matchTime";
import { API_URL } from "../../../settings";
import clubCrest from "../../../assets/logo.png";
import glovesImg from "../../../assets/red-gloves.png";

/*
 * Team sheet export for the group chat: every squad, its colour and its players, so each member can
 * find their name and team at a glance.
 *
 * The sheet is laid out off-screen and captured with html2canvas, and the preview shows that PNG
 * itself, so what you see is exactly what gets downloaded, copied or shared.
 */

const teamLogoUrl = (logoUrl?: string) =>
    !logoUrl ? undefined : logoUrl.startsWith("http") ? logoUrl : `${API_URL}${logoUrl}`;

const baseNameFor = (title: string) => `${fileSafe(title)}-team-sheet`;

/**
 * Reads an image into a data URL so the canvas never makes a cross-origin request of its own. Any
 * failure (no CORS header, 404, offline) resolves to undefined and the sheet shows initials.
 */
const toDataUrl = async (url: string): Promise<string | undefined> => {
    try {
        // no-store: the board's <img> tags may have cached this photo from a request without CORS.
        const res = await fetch(url, { mode: "cors", cache: "no-store" });
        return res.ok ? await blobToDataUrl(await res.blob()) : undefined;
    } catch {
        return undefined;
    }
};

type ImageMap = Record<string, string | undefined>;

const loadImages = async (urls: string[]): Promise<ImageMap> => {
    const unique = Array.from(new Set(urls));
    const entries = await Promise.all(unique.map(async (u) => [u, await toDataUrl(u)] as const));
    return Object.fromEntries(entries);
};

// ─── The card ───────────────────────────────────────────────────────────────

export interface TeamSheetSource {
    teams: Team[];
    tournamentName: string;
    tournamentDate?: string;
    venueName?: string;
    teamSize?: number;
}

interface SheetData {
    teams: Team[];
    title: string;
    tournamentDate?: string;
    venueName?: string;
    teamSize?: number;
    generatedAt: string;
}

const buildSheet = (src: TeamSheetSource): SheetData => ({
    teams: src.teams,
    title: src.tournamentName,
    tournamentDate: src.tournamentDate,
    venueName: src.venueName,
    teamSize: src.teamSize,
    generatedAt: formatMatchDate(new Date().toISOString()),
});

const imageUrlsOf = (sheet: SheetData) =>
    [
        ...sheet.teams.flatMap((t) => t.players.map((p) => toAbsolutePlayerPhotoUrl(p.photoUrl))),
        ...sheet.teams.map((t) => teamLogoUrl(t.logoUrl)),
    ].filter((u): u is string => Boolean(u));

const TeamColumn: React.FC<{ team: Team; images: ImageMap; solo: boolean }> = ({ team, images, solo }) => {
    const color = teamColor(team.teamId);
    const logo = images[teamLogoUrl(team.logoUrl) ?? ""];
    const players = sheetOrder(team.players);

    return (
        <div className={`tsheet-team${solo ? " tsheet-team--solo" : ""}`}>
            <div className="tsheet-team__band" style={{ background: color }} />
            <div
                className="tsheet-team__head"
                style={{ background: `linear-gradient(180deg, ${color}33 0%, rgba(255, 255, 255, 0) 100%)` }}
            >
                <div
                    className="tsheet-team__crest"
                    style={
                        logo
                            ? { backgroundImage: `url("${logo}")`, backgroundColor: "#0E1830", border: `2px solid ${color}` }
                            : { background: color }
                    }
                >
                    {/* "Team A" badges as A, not TA. */}
                    {!logo && initialsOf(team.teamName.replace(/^team\s+/i, "") || team.teamName)}
                </div>
                <div style={{ minWidth: 0 }}>
                    <div className="tsheet-team__name">{team.teamName}</div>
                    <div className="tsheet-team__count">
                        {players.length} {players.length === 1 ? "player" : "players"}
                    </div>
                </div>
            </div>

            <div className="tsheet-team__list">
                {players.length ? (
                    players.map((p) => {
                        const photo = images[toAbsolutePlayerPhotoUrl(p.photoUrl) ?? ""];
                        const position = matchPosition(p);
                        const code = positionCode(position);
                        return (
                            <div className="tsheet-row" key={p.playerId}>
                                <div
                                    className="tsheet-avatar"
                                    style={{
                                        borderColor: color,
                                        color,
                                        ...(photo ? { backgroundImage: `url("${photo}")` } : null),
                                    }}
                                >
                                    {!photo && initialsOf(p.playerName)}
                                </div>
                                <div className="tsheet-who">
                                    <div className="tsheet-name">{p.playerName}</div>
                                    {code && (
                                        <div className="tsheet-pos">
                                            <span
                                                className={`tsheet-pos__code tsheet-pos__code--${positionGroup(position).toLowerCase()}`}
                                            >
                                                {code}
                                            </span>
                                            {positionLabel(position)}
                                        </div>
                                    )}
                                </div>
                                <div className="tsheet-badges">
                                    {p.jerseyNumber ? <span className="tsheet-num">#{p.jerseyNumber}</span> : null}
                                    {p.isCaptain && <span className="tsheet-c">C</span>}
                                    {p.playingPosition === "GOALKEEPER" && (
                                        <img className="tsheet-gloves" src={glovesImg} alt="" />
                                    )}
                                </div>
                            </div>
                        );
                    })
                ) : (
                    <div className="tsheet-empty">No players yet</div>
                )}
            </div>
        </div>
    );
};

const InfoCell: React.FC<{ label: string; value: string; wide?: boolean }> = ({ label, value, wide }) => (
    <div className={`tsheet-info__cell${wide ? " tsheet-info__cell--wide" : ""}`}>
        <div className="tsheet-info__label">{label}</div>
        <div className="tsheet-info__value">{value}</div>
    </div>
);

/**
 * Sticks to what html2canvas paints faithfully: flat colours, linear gradients and background
 * images (it has no object-fit, so photos are cover-sized backgrounds). No SVG icons either: they
 * are rasterised on their own and lose `currentColor`, which turns them black.
 */
const TeamSheetCard = React.forwardRef<HTMLDivElement, SheetData & { images: ImageMap }>(
    ({ teams, title, tournamentDate, venueName, teamSize, generatedAt, images }, ref) => {
        const date = getMatchDateParts(tournamentDate);
        const single = teams.length === 1;
        const hasCaptain = teams.some((t) => t.players.some((p) => p.isCaptain));
        const hasKeeper = teams.some((t) => t.players.some((p) => p.playingPosition === "GOALKEEPER"));
        const playerCount = teams.reduce((sum, t) => sum + t.players.length, 0);

        return (
            <div ref={ref} className="tsheet">
                <div className="tsheet-head">
                    {/* On a light badge: the crest's navy outline vanishes against the navy card. */}
                    <div className="tsheet-crest">
                        <img src={clubCrest} alt="" />
                    </div>
                    <div className="tsheet-head__text">
                        <div className="tsheet-kicker">Team sheet</div>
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

                {/* Match facts as a strip of cells, label over value, so they line up whatever their
                    length. Values print in capitals (6-A-SIDE); the venue takes the width left over. */}
                <div className="tsheet-info">
                    {date && <InfoCell label="Kick-off" value={date.time} />}
                    {venueName && <InfoCell label="Venue" value={venueName} wide />}
                    {teamSize ? <InfoCell label="Format" value={`${teamSize}-a-side`} /> : null}
                    <InfoCell label="Teams" value={String(teams.length)} />
                    <InfoCell label="Players" value={String(playerCount)} />
                </div>

                <div className={`tsheet-grid${single ? " tsheet-grid--single" : ""}`}>
                    {teams.map((team, i) => (
                        <TeamColumn
                            key={team.teamId}
                            team={team}
                            images={images}
                            // An odd team out sits centred under the others rather than leaving a hole.
                            solo={!single && teams.length % 2 === 1 && i === teams.length - 1}
                        />
                    ))}
                </div>

                <div className="tsheet-foot">
                    <div className="tsheet-legend">
                        {hasCaptain && (
                            <span className="tsheet-legend__item">
                                <span className="tsheet-c">C</span> Captain
                            </span>
                        )}
                        {hasKeeper && (
                            <span className="tsheet-legend__item">
                                <img className="tsheet-gloves" src={glovesImg} alt="" /> Goalkeeper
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
TeamSheetCard.displayName = "TeamSheetCard";

// ─── Drawing ────────────────────────────────────────────────────────────────

interface DrawJob {
    sheet: SheetData;
    images: ImageMap;
    resolve: (png: Blob) => void;
    reject: (err: Error) => void;
}

/**
 * Draws a sheet off-screen and resolves with its PNG. Requests run one after another, and the card
 * is mounted only while it is being drawn. Render `portal` somewhere in the tree.
 */
const useTeamSheetDrawer = () => {
    const [job, setJob] = useState<DrawJob | null>(null);
    const cardRef = useRef<HTMLDivElement>(null);
    const queue = useRef<Promise<unknown>>(Promise.resolve());

    const draw = useCallback((sheet: SheetData): Promise<Blob> => {
        const run = queue.current.then(async () => {
            const images = await loadImages(imageUrlsOf(sheet));
            return new Promise<Blob>((resolve, reject) => setJob({ sheet, images, resolve, reject }));
        });
        queue.current = run.catch(() => undefined);
        return run;
    }, []);

    useEffect(() => {
        if (!job) return;
        (async () => {
            try {
                await nextPaint();
                await document.fonts?.ready;
                if (!cardRef.current) throw new Error("The team sheet did not render.");
                job.resolve(
                    await captureCard(cardRef.current, "The browser could not turn the team sheet into an image.")
                );
            } catch (e: any) {
                job.reject(e instanceof Error ? e : new Error("Could not build the team sheet image."));
            } finally {
                setJob((current) => (current === job ? null : current));
            }
        })();
    }, [job]);

    const portal = job
        ? createPortal(
              <div className="tsheet-host" aria-hidden>
                  <TeamSheetCard ref={cardRef} {...job.sheet} images={job.images} />
              </div>,
              document.body
          )
        : null;

    return { draw, portal };
};

// ─── Board tile ─────────────────────────────────────────────────────────────

/**
 * The squads header's export button. It opens the PNG preview, where the sheet can be downloaded,
 * copied or shared.
 */
const TeamSheetExport: React.FC<TeamSheetSource> = (props) => {
    const { draw, portal } = useTeamSheetDrawer();
    const [previewOpen, setPreviewOpen] = useState(false);

    const latest = useRef(props);
    latest.current = props;
    const drawNow = useCallback(() => draw(buildSheet(latest.current)), [draw]);

    return (
        <>
            <Button
                className="tb-export"
                icon={<PictureOutlined />}
                title="Share the squads in the group chat as one image"
                onClick={() => setPreviewOpen(true)}
            >
                Team sheet
            </Button>

            <PngPreviewModal
                open={previewOpen}
                onClose={() => setPreviewOpen(false)}
                title={`${props.tournamentName} team sheet`}
                fileName={`${baseNameFor(props.tournamentName)}.png`}
                drawingText="Drawing the team sheet…"
                failureText="Could not build the team sheet image."
                hint="Players can spot their name and team at a glance. Changed a squad? Close this and export again."
                draw={drawNow}
            />
            {portal}
        </>
    );
};

export default TeamSheetExport;
