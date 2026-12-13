import IPlayer from "../../interfaces/IPlayer";
import IPlayerPause from "../../interfaces/IPlayerPause";
import { PositionGroup, positionCode, positionGroup } from "../../utils/playerStatsUtils";

/** The status filters along the top of the Players page. */
export type PlayerFilter = "all" | "active" | "inactive" | "hold" | "noGk";

/** The lines of the team, for the position filter and the colour of each card. */
export const LINES: Array<{ key: PositionGroup; plural: string }> = [
  { key: "GK", plural: "goalkeepers" },
  { key: "DEF", plural: "defenders" },
  { key: "MID", plural: "midfielders" },
  { key: "FWD", plural: "forwards" },
];

/** Their line, or null with no position set (positionGroup alone would call that midfield). */
export const lineOf = (player: IPlayer): PositionGroup | null =>
  positionCode(player.playingPosition) ? positionGroup(player.playingPosition) : null;

/**
 * An admin has switched "Goalkeeper Rotation" off for this player. Only active players count,
 * since an inactive player is out of every rotation anyway. Compared with false on purpose,
 * so a response without the field lists nobody instead of everybody.
 */
export const isOutOfGkRotation = (player: IPlayer) => Boolean(player.active) && player.gkEligible === false;

/** Empty strings, whitespace and placeholder dashes are no data. */
export const hasText = (value?: string | null): value is string => {
  const trimmed = value?.trim();
  return !!trimmed && trimmed !== "—" && trimmed !== "-";
};

/** One definition of each filter, used by the counts and the list alike so they always agree. */
export const filterTests = (
  holdByPlayer: Map<number, IPlayerPause>
): Record<PlayerFilter, (player: IPlayer) => boolean> => ({
  all: () => true,
  active: (player) => Boolean(player.active),
  inactive: (player) => !player.active,
  hold: (player) => holdByPlayer.has(player.id),
  noGk: isOutOfGkRotation,
});

/** Name, email, employee ID or MS Teams ID, or three or more digits of the phone number. */
export const matchesSearch = (player: IPlayer, search: string): boolean => {
  const term = search.trim().toLowerCase();
  if (!term) return true;
  // Phone numbers are typed with and without dashes and spaces, so they are compared as digits.
  const digits = term.replace(/\D/g, "");
  return Boolean(
    player.name?.toLowerCase().includes(term) ||
      player.email?.toLowerCase().includes(term) ||
      player.employeeId?.toLowerCase().includes(term) ||
      player.skypeId?.toLowerCase().includes(term) ||
      (digits.length >= 3 && player.mobileNo?.replace(/\D/g, "").includes(digits))
  );
};

/** Active first, then by name: the order of a team sheet. */
export const bySheetOrder = (a: IPlayer, b: IPlayer) =>
  Number(Boolean(b.active)) - Number(Boolean(a.active)) || (a.name ?? "").localeCompare(b.name ?? "");

export const initialsOf = (name?: string) =>
  (name ?? "")
    .split(" ")
    .map((part) => part[0])
    .join("")
    .toUpperCase()
    .substring(0, 2);
