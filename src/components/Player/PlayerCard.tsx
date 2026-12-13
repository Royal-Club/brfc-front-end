import React from "react";
import { Button, Dropdown, Tooltip, message } from "antd";
import type { MenuProps } from "antd";
import { EditOutlined, EllipsisOutlined, MessageOutlined, PhoneOutlined } from "@ant-design/icons";
import { Link } from "react-router-dom";
import dayjs from "dayjs";
import IPlayer from "../../interfaces/IPlayer";
import IPlayerPause, { PAUSE_REASON_LABEL } from "../../interfaces/IPlayerPause";
import PlayerAvatar from "../Util/PlayerAvatar";
import { RolePill, byRank } from "../Admin/roleMeta";
import { toAbsolutePlayerPhotoUrl } from "../../utils/playerPhotoUtils";
import { positionCode, positionLabel } from "../../utils/playerStatsUtils";
import { hasText, initialsOf, isOutOfGkRotation, lineOf } from "./playerFilters";

export interface PlayerCardProps {
  player: IPlayer;
  isMe?: boolean;
  /** Their running hold on monthly contributions, if any. */
  hold?: IPlayerPause;
  /** Admins only: the GK rotation flag, Edit and the more menu. */
  manage?: { onEdit: () => void; menu: MenuProps["items"] };
}

const holdText = (hold: IPlayerPause) =>
  `On hold since ${dayjs(hold.fromMonth).format("MMM YYYY")}: ${PAUSE_REASON_LABEL[hold.reason] ?? hold.reason}` +
  (hold.note ? `, ${hold.note}` : "");

/**
 * One player on the squad list, as a card in their line's colour: goalkeepers amber, defenders
 * blue, midfielders green, forwards red, as on the team sheets. Anywhere on it opens the profile.
 */
const PlayerCard: React.FC<PlayerCardProps> = ({ player, isMe = false, hold, manage }) => {
  const line = lineOf(player);
  const code = positionCode(player.playingPosition);
  const roles = [...(player.roles ?? [])].filter((role) => role.name !== "PLAYER").sort(byRank);
  const phone = hasText(player.mobileNo) ? player.mobileNo.trim() : null;
  // Stored as skypeId: the club moved from Skype to Microsoft Teams and the field kept its name.
  const teamsId = hasText(player.skypeId) ? player.skypeId.trim() : null;

  const copyTeamsId = () => {
    if (!teamsId) return;
    navigator.clipboard?.writeText(teamsId).then(
      () => message.success("MS Teams ID copied"),
      () => message.error("Couldn't copy the MS Teams ID")
    );
  };

  const className = [
    "pl-card",
    `pos-tone--${line ? line.toLowerCase() : "none"}`,
    player.active ? "" : "is-inactive",
    isMe ? "is-me" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <li className={className}>
      {/* The position, printed large behind the card like a number on a shirt. */}
      {code && (
        <span className="pl-card__mark" aria-hidden>
          {code}
        </span>
      )}

      <div className="pl-card__head">
        <div className="pl-card__photo">
          <PlayerAvatar
            src={toAbsolutePlayerPhotoUrl(player.photoUrl) || undefined}
            name={player.name}
            size={56}
            className="pl-card__avatar"
          >
            {initialsOf(player.name)}
          </PlayerAvatar>
          {code && (
            <span className="pl-card__pos" title={positionLabel(player.playingPosition)}>
              {code}
            </span>
          )}
        </div>

        <div className="pl-card__who">
          {/* Stretched over the card, so anywhere on it opens the profile. */}
          <Link to={`/players/${player.id}`} className="pl-card__name" title={player.name}>
            {player.name}
          </Link>
          <div className="pl-card__email" title={player.email}>
            {player.email}
          </div>
          {(player.employeeId || isMe || !player.active || hold || (manage && isOutOfGkRotation(player))) && (
            <div className="pl-card__tags">
              {player.employeeId && (
                <span className="pl-card__id" title="Employee ID">
                  ID {player.employeeId}
                </span>
              )}
              {isMe && <span className="pl-tag pl-tag--me">You</span>}
              {!player.active && <span className="pl-tag">Inactive</span>}
              {hold && (
                <Tooltip title={holdText(hold)}>
                  <span className="pl-tag pl-tag--hold">On hold</span>
                </Tooltip>
              )}
              {manage && isOutOfGkRotation(player) && (
                <Tooltip title="Goalkeeper rotation is off, so they're never ranked for a turn in goal. Change it from Edit.">
                  <span className="pl-tag pl-tag--help">No GK</span>
                </Tooltip>
              )}
            </div>
          )}
        </div>
      </div>

      <dl className="pl-card__stats">
        <div className="pl-stat pl-stat--pos">
          <dt>Position</dt>
          <dd title={code ? positionLabel(player.playingPosition) : undefined}>
            {code ? positionLabel(player.playingPosition) : "Not set"}
          </dd>
        </div>
        <div className="pl-stat">
          <dt>Phone</dt>
          <dd>
            {phone ? (
              <a className="pl-card__link" href={`tel:${phone.replace(/[^\d+]/g, "")}`} title={`Call ${player.name}`}>
                <PhoneOutlined /> {phone}
              </a>
            ) : (
              "—"
            )}
          </dd>
        </div>
      </dl>

      {(roles.length > 0 || teamsId || manage) && (
        <div className="pl-card__foot">
          <div className="pl-card__roles">
            {roles.map((role) => (
              <RolePill key={role.id} name={role.name} />
            ))}
          </div>
          <div className="pl-card__actions">
            {teamsId && (
              <Tooltip title={`MS Teams: ${teamsId} (click to copy)`}>
                <Button
                  size="small"
                  className="pl-btn"
                  icon={<MessageOutlined />}
                  onClick={copyTeamsId}
                  aria-label={`Copy ${player.name}'s MS Teams ID`}
                />
              </Tooltip>
            )}
            {manage && (
              <>
                <Button
                  size="small"
                  className="pl-btn"
                  icon={<EditOutlined />}
                  onClick={manage.onEdit}
                  aria-label={`Edit ${player.name}`}
                >
                  Edit
                </Button>
                <Dropdown menu={{ items: manage.menu }} trigger={["click"]} placement="bottomRight">
                  <Button
                    size="small"
                    className="pl-btn"
                    icon={<EllipsisOutlined />}
                    aria-label={`More for ${player.name}`}
                  />
                </Dropdown>
              </>
            )}
          </div>
        </div>
      )}
    </li>
  );
};

export default PlayerCard;
