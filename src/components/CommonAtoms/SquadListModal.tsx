import React, { useEffect, useMemo, useState } from "react";
import { Input, Modal, Skeleton } from "antd";
import { MessageOutlined, SearchOutlined, TeamOutlined } from "@ant-design/icons";
import PlayerAvatar from "../Util/PlayerAvatar";
import { SQUAD_STATS, SquadStatusKey } from "./MatchdayHero";
import { TournamentPlayerInfoType } from "../../state/features/tournaments/tournamentTypes";
import { toAbsolutePlayerPhotoUrl } from "../../utils/playerPhotoUtils";
import { initialsOf } from "../Tournaments/squadUtils";
// Styles: theme/squadListModal.css, loaded once in index.tsx.

/** Past this many names the list gets a search box. */
const SEARCH_FROM = 8;

const EMPTY_TEXT: Record<SquadStatusKey, string> = {
    confirmed: "No one has confirmed yet.",
    pending: "Everyone has replied.",
    "not-joining": "No one has dropped out.",
};

const statusOf = (p: TournamentPlayerInfoType): SquadStatusKey =>
    p.participationStatus === true ? "confirmed" : p.participationStatus === false ? "not-joining" : "pending";

export interface SquadListModalProps {
    open: boolean;
    /** The list on show. The tabs switch it without closing the popup. */
    status: SquadStatusKey;
    onStatusChange: (status: SquadStatusKey) => void;
    onClose: () => void;
    /** Every player on the RSVP list; the popup sorts them by answer itself. */
    players: TournamentPlayerInfoType[];
    /** Pinned to the top and marked "You". */
    currentUserId?: number;
    /** Shown under the header tab, e.g. the match name. */
    matchName?: string;
    /** The list is still loading, so show placeholders rather than an empty state. */
    loading?: boolean;
}

const SquadListModal: React.FC<SquadListModalProps> = ({
    open,
    status,
    onStatusChange,
    onClose,
    players,
    currentUserId,
    matchName,
    loading,
}) => {
    const [query, setQuery] = useState("");

    useEffect(() => {
        if (!open) setQuery("");
    }, [open]);

    const groups = useMemo(() => {
        const byStatus: Record<SquadStatusKey, TournamentPlayerInfoType[]> = {
            confirmed: [],
            pending: [],
            "not-joining": [],
        };
        players.forEach((p) => byStatus[statusOf(p)].push(p));
        (Object.keys(byStatus) as SquadStatusKey[]).forEach((k) =>
            byStatus[k].sort((a, b) => {
                if (a.playerId === currentUserId) return -1;
                if (b.playerId === currentUserId) return 1;
                return a.playerName.localeCompare(b.playerName);
            })
        );
        return byStatus;
    }, [players, currentUserId]);

    const active = SQUAD_STATS.find((s) => s.key === status) ?? SQUAD_STATS[0];
    const list = groups[status];
    const needle = query.trim().toLowerCase();
    const shown = needle
        ? list.filter(
            (p) => p.playerName.toLowerCase().includes(needle) || String(p.employeeId).toLowerCase().includes(needle)
        )
        : list;
    const showSearch = list.length > SEARCH_FROM || needle.length > 0;

    return (
        <Modal
            open={open}
            onCancel={onClose}
            footer={null}
            title={null}
            width={640}
            centered
            className="sqd-modal"
            styles={{ content: { padding: 0, background: "transparent", boxShadow: "none" } }}
        >
            <div className="sqd" style={{ "--c": active.color } as React.CSSProperties}>
                <div className="sqd-head">
                    <div className="mdc-tabrow">
                        <span className="mdc-tab">
                            <TeamOutlined />
                            <span>Squad list</span>
                        </span>
                        <span className="mdc-tab__stripes" aria-hidden />
                    </div>

                    <h3 className="sqd-title">
                        {active.label}
                        <span className="sqd-title__count">
                            {list.length} of {players.length}
                        </span>
                    </h3>
                    {matchName && <div className="sqd-sub">{matchName}</div>}

                    <div className="sqd-tabs" role="group" aria-label="Show players who are">
                        {SQUAD_STATS.map((s) => (
                            <button
                                key={s.key}
                                type="button"
                                className={`sqd-tab${s.key === status ? " is-active" : ""}`}
                                style={{ "--c": s.color, "--c-bg": `${s.color}24` } as React.CSSProperties}
                                aria-pressed={s.key === status}
                                onClick={() => onStatusChange(s.key)}
                            >
                                <span className="sqd-tab__icon" aria-hidden>
                                    {s.icon}
                                </span>
                                <span className="sqd-tab__label">{s.label}</span>
                                <span className="sqd-tab__num">{groups[s.key].length}</span>
                            </button>
                        ))}
                    </div>

                    {showSearch && (
                        <Input
                            className="sqd-search"
                            prefix={<SearchOutlined />}
                            placeholder="Search name or ID"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            allowClear
                        />
                    )}
                </div>

                <div className="sqd-body">
                    {loading && players.length === 0 ? (
                        <div className="sqd-grid">
                            {Array.from({ length: 6 }, (_, i) => (
                                <div key={i} className="sqd-row sqd-row--ghost">
                                    <Skeleton.Avatar active size={38} />
                                    <Skeleton.Input active size="small" style={{ width: 140 }} />
                                </div>
                            ))}
                        </div>
                    ) : shown.length === 0 ? (
                        <div className="sqd-empty">
                            <span className="sqd-empty__icon" aria-hidden>
                                {needle ? <SearchOutlined /> : active.icon}
                            </span>
                            {needle ? `No player matches "${query.trim()}".` : EMPTY_TEXT[status]}
                        </div>
                    ) : (
                        <ul className="sqd-grid" aria-label={`${active.label} players`}>
                            {shown.map((p, i) => {
                                const isMe = p.playerId === currentUserId;
                                const photo = toAbsolutePlayerPhotoUrl(p.photoUrl);
                                const note = p.comments?.trim();
                                return (
                                    <li key={p.playerId} className={`sqd-row${isMe ? " is-me" : ""}`}>
                                        <span className="sqd-row__num">{String(i + 1).padStart(2, "0")}</span>
                                        <PlayerAvatar size={38} src={photo} name={p.playerName} className="sqd-row__avatar">
                                            {initialsOf(p.playerName)}
                                        </PlayerAvatar>
                                        <div className="sqd-row__text">
                                            <div className="sqd-row__name">
                                                <span className="sqd-row__name-text" title={p.playerName}>
                                                    {p.playerName}
                                                </span>
                                                {isMe && <span className="sqd-chip sqd-chip--me">You</span>}
                                                {p.isCaptain && <span className="sqd-chip" title="Captain">C</span>}
                                                {p.playingPosition === "GOALKEEPER" && (
                                                    <span className="sqd-chip" title="Goalkeeper">GK</span>
                                                )}
                                            </div>
                                            <div className="sqd-row__id">ID {p.employeeId}</div>
                                            {note && (
                                                <div className="sqd-row__note" title={note}>
                                                    <MessageOutlined />
                                                    <span>{note}</span>
                                                </div>
                                            )}
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            </div>
        </Modal>
    );
};

export default SquadListModal;
