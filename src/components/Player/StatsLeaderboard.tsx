import React from "react";
import { Avatar } from "antd";
import { Link } from "react-router-dom";
import { positionCode, positionGroup, positionLabel } from "../../utils/playerStatsUtils";
import { initialsOf } from "./playerFilters";
import { RankedRow, StatKey, sortOf } from "./playerStatsBoard";

/** The stat columns, left to right. */
const COLUMNS: StatKey[] = ["matchesPlayed", "goalsScored", "assists", "goalsAndAssists"];

export interface StatsLeaderboardProps {
  /** The page of rows to show, ranked. */
  rows: RankedRow[];
  sortKey: StatKey;
  /** The leader's value on the ranked stat: each row's bar is measured against it. */
  best: number;
  photos: Record<number, string | undefined>;
  meId?: number;
}

/**
 * The league table: rank, player, their numbers and their cards. The top three wear medal colours,
 * and a bar under each row shows how close they are to the leader on the stat it is ranked by.
 * Phones fold each row into a card with the numbers under the name.
 */
export default function StatsLeaderboard({ rows, sortKey, best, photos, meId }: StatsLeaderboardProps) {
  return (
    <div className="ps-table" data-sort={sortKey}>
      {/* Column headings; every cell below also names its number for screen readers. */}
      <div className="ps-row ps-row--head" aria-hidden>
        <span className="ps-rank">#</span>
        <span className="ps-player">Player</span>
        {COLUMNS.map((key) => (
          <span key={key} className={`ps-stat${key === sortKey ? " is-sorted" : ""}`} title={sortOf(key).label}>
            {sortOf(key).short}
          </span>
        ))}
        <span className="ps-cards">Cards</span>
      </div>

      <ol className="ps-rows" aria-label={`Leaderboard by ${sortOf(sortKey).label.toLowerCase()}`}>
        {rows.map(({ row, rank }) => {
          const stats = row.statistics;
          const code = positionCode(row.position);
          const line = code ? positionGroup(row.position).toLowerCase() : "none";
          const medal = rank <= 3 && stats[sortKey] > 0 ? ` is-podium is-p${rank}` : "";
          const isMe = row.playerId === meId;
          const share = best > 0 ? stats[sortKey] / best : 0;
          return (
            <li
              key={row.playerId}
              className={`ps-row pos-tone--${line}${medal}${isMe ? " is-me" : ""}`}
              style={{ "--share": share } as React.CSSProperties}
            >
              <span className="ps-rank">
                <span className="ps-sr">Rank </span>
                {rank}
              </span>

              <div className="ps-player">
                <Avatar className="ps-face ps-player__face" size={40} src={photos[row.playerId]}>
                  {initialsOf(row.playerName)}
                </Avatar>
                <div className="ps-player__who">
                  <span className="ps-player__line">
                    <Link to={`/players/${row.playerId}`} className="ps-player__name" title={row.playerName}>
                      {row.playerName}
                    </Link>
                    {isMe && <span className="ps-you">You</span>}
                  </span>
                  <span className="ps-player__pos">
                    {code && <span className="ps-pos">{code}</span>}
                    {code ? positionLabel(row.position) : "No position"}
                  </span>
                </div>
              </div>

              {COLUMNS.map((key) => (
                <span
                  key={key}
                  className={`ps-stat${key === sortKey ? " is-sorted" : ""}${stats[key] === 0 ? " is-zero" : ""}`}
                >
                  <b className="ps-stat__value">{stats[key]}</b>{" "}
                  <span className="ps-stat__label" aria-hidden>
                    {sortOf(key).short}
                  </span>
                  <span className="ps-sr">{sortOf(key).label}</span>
                </span>
              ))}

              <span className="ps-cards">
                <span className={`ps-card ps-card--yellow${stats.yellowCards === 0 ? " is-zero" : ""}`} title="Yellow cards">
                  {stats.yellowCards}
                  <span className="ps-sr"> yellow cards</span>
                </span>
                <span className={`ps-card ps-card--red${stats.redCards === 0 ? " is-zero" : ""}`} title="Red cards">
                  {stats.redCards}
                  <span className="ps-sr"> red cards</span>
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
