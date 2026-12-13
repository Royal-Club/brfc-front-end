import React from "react";
import { Avatar } from "antd";
import { IPlayerStatisticsData } from "../../state/features/statistics/statisticsTypes";
import { BallIcon, BootIcon, ScoreboardIcon, TrophyIcon } from "../Rankings/SportIcons";
import { initialsOf } from "./playerFilters";
import { STAT_SORTS, StatKey, leaderOf } from "./playerStatsBoard";

const ICON: Record<StatKey, React.ReactNode> = {
  goalsAndAssists: <TrophyIcon />,
  goalsScored: <BootIcon />,
  assists: <BallIcon />,
  matchesPlayed: <ScoreboardIcon />,
};

export interface StatLeadersProps {
  rows: IPlayerStatisticsData[];
  /** The stat the leaderboard is ranked by: its tile is lit. */
  sortKey: StatKey;
  onSort: (key: StatKey) => void;
  photos: Record<number, string | undefined>;
}

/**
 * One tile per stat with whoever leads it, like the award boards at a stadium. Each tile also
 * ranks the leaderboard by its stat.
 */
export default function StatLeaders({ rows, sortKey, onSort, photos }: StatLeadersProps) {
  return (
    <div className="ps-leaders" role="group" aria-label="Rank the leaderboard by">
      {STAT_SORTS.map((sort) => {
        const lead = leaderOf(rows, sort.key);
        const on = sort.key === sortKey;
        return (
          <button
            key={sort.key}
            type="button"
            className={`ps-leader ps-leader--${sort.key}${on ? " is-on" : ""}`}
            aria-pressed={on}
            onClick={() => onSort(sort.key)}
          >
            <span className="ps-leader__top">
              <span className="ps-leader__icon">{ICON[sort.key]}</span>
              <span className="ps-leader__award">{sort.award}</span>
            </span>{" "}
            <span className="ps-leader__score">
              <span className="ps-leader__value">{lead?.value ?? 0}</span>{" "}
              <span className="ps-leader__unit">{sort.label}</span>
            </span>{" "}
            <span className="ps-leader__who">
              {lead ? (
                <>
                  <Avatar className="ps-face" size={24} src={photos[lead.player.playerId]}>
                    {initialsOf(lead.player.playerName)}
                  </Avatar>
                  <span className="ps-leader__name">{lead.player.playerName}</span>
                  {lead.others > 0 && (
                    <span className="ps-leader__more" title={`Level with ${lead.others} more`}>
                      +{lead.others}
                    </span>
                  )}
                </>
              ) : (
                <span className="ps-leader__name is-none">Nobody yet</span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
