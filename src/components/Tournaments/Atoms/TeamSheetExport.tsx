import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button, Modal, Spin, message } from "antd";
import {
    CopyOutlined,
    DownloadOutlined,
    PictureOutlined,
    ReloadOutlined,
    ShareAltOutlined,
} from "@ant-design/icons";
import type { Player, Team } from "../tournamentTypes";
import { initialsOf, lineRank, matchPosition, teamColor } from "../squadUtils";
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

const CLUB_NAME = "BJIT Royal Football Club";

const teamLogoUrl = (logoUrl?: string) =>
    !logoUrl ? undefined : logoUrl.startsWith("http") ? logoUrl : `${API_URL}${logoUrl}`;

/**
 * Team-sheet order: keeper, defence, midfield, attack, then anyone without a position. The captain
 * leads their line, and the rest go by name so a player still finds themself fast.
 */
const sheetOrder = (players: Player[]) =>
    [...players].sort(
        (a, b) =>
            lineRank(a) - lineRank(b) ||
            Number(Boolean(b.isCaptain)) - Number(Boolean(a.isCaptain)) ||
            (a.playerName || "").localeCompare(b.playerName || "")
    );

const baseNameFor = (title: string) =>
    `${title.trim().replace(/[^\w.-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || "tournament"}-team-sheet`;

const blobToDataUrl = (blob: Blob) =>
    new Promise<string | undefined>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : undefined);
        reader.readAsDataURL(blob);
    });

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

const nextPaint = () =>
    new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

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

const captureCard = async (node: HTMLElement): Promise<Blob> => {
    const { default: html2canvas } = await import("html2canvas");
    const canvas = await html2canvas(node, {
        backgroundColor: "#0E1830",
        // 2x keeps names crisp after chat apps recompress the image.
        scale: 2,
        useCORS: true,
        logging: false,
        scrollX: 0,
        scrollY: 0,
        windowWidth: node.offsetWidth,
        windowHeight: node.offsetHeight,
        onclone: (_doc, cloned) => {
            // The live card waits off-screen; in the clone it moves into view to be drawn.
            const host = cloned.parentElement;
            if (host) host.style.left = "0px";
        },
    });
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!png) throw new Error("The browser could not turn the team sheet into an image.");
    return png;
};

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
                job.resolve(await captureCard(cardRef.current));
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

// ─── PNG preview dialog ─────────────────────────────────────────────────────

interface PreviewProps {
    open: boolean;
    onClose: () => void;
    tournamentName: string;
    /** Draws a fresh sheet from the squads as they are now. */
    draw: () => Promise<Blob>;
}

const TeamSheetPreview: React.FC<PreviewProps> = ({ open, onClose, tournamentName, draw }) => {
    const [blob, setBlob] = useState<Blob | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string>();
    const [error, setError] = useState<string>();
    const [attempt, setAttempt] = useState(0);

    // Through a ref so the sheet is drawn on open (or retry) only: a squad refetch while the
    // dialog is up must not swap the image under the person sharing it.
    const drawRef = useRef(draw);
    drawRef.current = draw;

    useEffect(() => {
        setBlob(null);
        setError(undefined);
        if (!open) return;
        let cancelled = false;
        drawRef
            .current()
            .then((png) => {
                if (!cancelled) setBlob(png);
            })
            .catch((e: Error) => {
                if (!cancelled) setError(e.message || "Could not build the team sheet image.");
            });
        return () => {
            cancelled = true;
        };
    }, [open, attempt]);

    useEffect(() => {
        setPreviewUrl(undefined);
        if (!blob) return;
        let cancelled = false;
        // A data URL rather than an object URL: there is nothing to revoke, so the dialog's closing
        // animation never asks for an image that has already been freed.
        blobToDataUrl(blob).then((url) => {
            if (!cancelled) setPreviewUrl(url);
        });
        return () => {
            cancelled = true;
        };
    }, [blob]);

    const fileName = `${baseNameFor(tournamentName)}.png`;
    const shareFile = useMemo(
        () => (blob ? new File([blob], fileName, { type: "image/png" }) : null),
        [blob, fileName]
    );
    const canShare =
        !!shareFile && typeof navigator.canShare === "function" && navigator.canShare({ files: [shareFile] });
    const canCopy = typeof ClipboardItem !== "undefined" && typeof navigator.clipboard?.write === "function";

    const handleDownload = async () => {
        if (!blob) return;
        const fileSaver = await import("file-saver");
        fileSaver.saveAs(blob, fileName);
    };

    const handleCopy = async () => {
        if (!blob) return;
        try {
            await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
            message.success("Copied. Paste it straight into the group chat.");
        } catch {
            message.error("This browser would not copy the image. Download it instead.");
        }
    };

    const handleShare = async () => {
        if (!shareFile) return;
        try {
            await navigator.share({ files: [shareFile], title: `${tournamentName} team sheet` });
        } catch (e: any) {
            if (e?.name !== "AbortError") message.error("Sharing failed. Download the image instead.");
        }
    };

    return (
        <Modal
            open={open}
            onCancel={onClose}
            aria-label={`${tournamentName} team sheet`}
            width={640}
            centered
            footer={[
                canCopy && (
                    <Button key="copy" icon={<CopyOutlined />} disabled={!blob} onClick={handleCopy}>
                        Copy image
                    </Button>
                ),
                canShare && (
                    <Button key="share" icon={<ShareAltOutlined />} onClick={handleShare}>
                        Share
                    </Button>
                ),
                <Button key="download" type="primary" icon={<DownloadOutlined />} disabled={!blob} onClick={handleDownload}>
                    Download PNG
                </Button>,
            ]}
        >
            <div className="tsheet-preview">
                {previewUrl ? (
                    <img src={previewUrl} alt={`${tournamentName} team sheet`} />
                ) : error ? (
                    <div className="tsheet-preview__wait">
                        <span>{error}</span>
                        <Button icon={<ReloadOutlined />} onClick={() => setAttempt((n) => n + 1)}>
                            Try again
                        </Button>
                    </div>
                ) : (
                    <div className="tsheet-preview__wait">
                        <Spin />
                        <span>Drawing the team sheet…</span>
                    </div>
                )}
            </div>
            {previewUrl && (
                <div className="tsheet-preview__hint">
                    Players can spot their name and team at a glance. Changed a squad? Close this and export
                    again.
                </div>
            )}
        </Modal>
    );
};

// ─── Board tile ─────────────────────────────────────────────────────────────

/** Clipboard with a tactics board, a download badge and a ball. Decorative. */
const TeamSheetArt: React.FC = () => (
    <svg className="tb-export__art" viewBox="0 0 150 100" aria-hidden focusable="false">
        <defs>
            <linearGradient id="tbx-gold" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#EED9A4" />
                <stop offset="1" stopColor="#C6A15B" />
            </linearGradient>
            <linearGradient id="tbx-board" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#2A4170" />
                <stop offset="1" stopColor="#1B2A4A" />
            </linearGradient>
            <radialGradient id="tbx-glow" cx="0.5" cy="0.5" r="0.5">
                <stop offset="0" stopColor="#C6A15B" stopOpacity="0.32" />
                <stop offset="1" stopColor="#C6A15B" stopOpacity="0" />
            </radialGradient>
        </defs>

        <ellipse cx="72" cy="56" rx="64" ry="42" fill="url(#tbx-glow)" />

        {/* Clipboard, tilted a touch */}
        <g transform="rotate(-6 66 52)">
            <rect x="38" y="12" width="58" height="78" rx="8" fill="url(#tbx-board)" stroke="#C6A15B" strokeWidth="1.6" />
            <rect x="44" y="22" width="46" height="62" rx="4" fill="#EEF3FB" />
            {/* Pitch markings */}
            <g fill="none" stroke="#9DB2D3" strokeWidth="1.2">
                <rect x="48" y="26" width="38" height="54" rx="1.5" />
                <line x1="48" y1="53" x2="86" y2="53" />
                <circle cx="67" cy="53" r="6" />
                <rect x="58" y="26" width="18" height="8" />
                <rect x="58" y="72" width="18" height="8" />
            </g>
            {/* Tactics: ours (o), theirs (x), the run */}
            <g fill="none" strokeWidth="1.8" strokeLinecap="round">
                <circle cx="56" cy="64" r="2.6" stroke="#4C8DFF" />
                <circle cx="76" cy="66" r="2.6" stroke="#4C8DFF" />
                <circle cx="66" cy="44" r="2.6" stroke="#4C8DFF" />
                <path d="M55 37l4 4M59 37l-4 4M74 39l4 4M78 39l-4 4" stroke="#E5484D" />
                <path d="M58 61 C 62 52, 70 50, 74 45" stroke="#14213D" strokeDasharray="2.5 2.5" />
                <path d="M71 44.5l3.4 0.2-1 3.2" stroke="#14213D" />
            </g>
            {/* Clip */}
            <rect x="55" y="7" width="24" height="11" rx="3.5" fill="url(#tbx-gold)" stroke="#8C6E33" strokeWidth="0.8" />
            <circle cx="67" cy="10.5" r="1.8" fill="#14213D" />
        </g>

        {/* Ball */}
        <g transform="translate(118 30)">
            <circle r="10" fill="#F5F7FA" stroke="#0E1830" strokeWidth="1.2" />
            <path d="M0-4.2 4 -1.3 2.5 3.4h-5L-4-1.3z" fill="#0E1830" />
            <path d="M0-4.2V-10M4-1.3 9.5-3M2.5 3.4 6 8.5M-2.5 3.4-6 8.5M-4-1.3-9.5-3" stroke="#0E1830" strokeWidth="1" />
        </g>

        {/* Download badge */}
        <g transform="translate(104 74)">
            <circle r="15" fill="url(#tbx-gold)" stroke="#0E1830" strokeWidth="3" />
            <path d="M0-7v9M-4.5-1.5 0 3l4.5-4.5M-7 6.5h14" fill="none" stroke="#0E1830" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </g>
    </svg>
);

/**
 * The export card at the end of the squads board. Its button opens the PNG preview, where the sheet
 * can be downloaded, copied or shared.
 */
const TeamSheetExport: React.FC<TeamSheetSource> = (props) => {
    const { draw, portal } = useTeamSheetDrawer();
    const [previewOpen, setPreviewOpen] = useState(false);

    const latest = useRef(props);
    latest.current = props;
    const drawNow = useCallback(() => draw(buildSheet(latest.current)), [draw]);

    return (
        <div className="tb-export">
            <TeamSheetArt />
            <div className="tb-export__title">Export Team Sheet</div>
            <div className="tb-export__desc">Share the squads in the group chat as one image.</div>

            <Button
                className="tb-export__cta"
                block
                icon={<PictureOutlined />}
                onClick={() => setPreviewOpen(true)}
            >
                Export PNG
            </Button>

            <TeamSheetPreview
                open={previewOpen}
                onClose={() => setPreviewOpen(false)}
                tournamentName={props.tournamentName}
                draw={drawNow}
            />
            {portal}
        </div>
    );
};

export default TeamSheetExport;
