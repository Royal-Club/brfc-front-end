import React, { useMemo, useRef, useState } from "react";
import { Avatar, Dropdown } from "antd";
import {
    DownOutlined,
    LogoutOutlined,
    MoonOutlined,
    RightOutlined,
    SettingOutlined,
    SunOutlined,
    UserOutlined,
} from "@ant-design/icons";
import { RolePill, byRank, roleMeta } from "../Admin/roleMeta";
import { initialsOf } from "../Tournaments/squadUtils";
import glovesImage from "../../assets/red-gloves.png";
import "./AccountMenu.css";

interface AccountMenuProps {
    name: string;
    email?: string;
    image?: string;
    roles: string[];
    isDarkMode: boolean;
    onThemeChange: (dark: boolean) => void;
    /** Phones show the avatar alone in the top bar. */
    compact: boolean;
    /** Turns in goal so far; left out until the history has loaded. */
    goalkeepingTurns?: number;
    onProfile: () => void;
    onGoalkeeping: () => void;
    onSettings: () => void;
    onLogout: () => void;
}

/**
 * The account chip in the top bar and the panel it opens: who you are, your roles, your own pages,
 * the theme and log out.
 */
export default function AccountMenu({
    name,
    email,
    image,
    roles,
    isDarkMode,
    onThemeChange,
    compact,
    goalkeepingTurns,
    onProfile,
    onGoalkeeping,
    onSettings,
    onLogout,
}: AccountMenuProps) {
    const [open, setOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement>(null);

    // Most senior first. Player is everyone's, so it only shows when it's all they hold.
    const sortedRoles = useMemo(
        () => [...roles].filter(Boolean).map(role => ({ name: role })).sort(byRank).map(role => role.name),
        [roles]
    );
    const shownRoles = sortedRoles.filter(role => role !== "PLAYER");
    const pillRoles = shownRoles.length > 0 ? shownRoles : sortedRoles;
    const primaryRole = sortedRoles[0];

    /** Close first, so the page a choice opens isn't covered by the panel. */
    const choose = (action: () => void) => () => {
        setOpen(false);
        action();
    };

    const closeOnEscape = (event: React.KeyboardEvent) => {
        if (event.key !== "Escape") return;
        setOpen(false);
        triggerRef.current?.focus();
    };

    const panel = (
        <div className={`acct acct--${isDarkMode ? "dark" : "light"}`} role="dialog" aria-label="Account" onKeyDown={closeOnEscape}>
            <div className="acct__head">
                <Avatar className="acct__avatar" src={image || undefined} alt="" size={46}>
                    {initialsOf(name)}
                </Avatar>
                <div className="acct__who">
                    <div className="acct__name" title={name}>
                        {name}
                    </div>
                    {email && (
                        <div className="acct__email" title={email}>
                            {email}
                        </div>
                    )}
                </div>
                {pillRoles.length > 0 && (
                    <div className="acct__roles">
                        {pillRoles.map(role => (
                            <RolePill key={role} name={role} />
                        ))}
                    </div>
                )}
            </div>

            <div className="acct__items">
                <button type="button" className="acct__item" onClick={choose(onProfile)}>
                    <span className="acct__icon">
                        <UserOutlined />
                    </span>
                    <span className="acct__label">My profile</span>
                    <RightOutlined className="acct__chev" />
                </button>
                <button type="button" className="acct__item" onClick={choose(onGoalkeeping)}>
                    <span className="acct__icon">
                        <img src={glovesImage} alt="" className="acct__gloves" />
                    </span>
                    <span className="acct__label">Goalkeeping history</span>
                    {goalkeepingTurns !== undefined && (
                        <span className="acct__count" title={`${goalkeepingTurns} turns in goal`}>
                            {goalkeepingTurns}
                        </span>
                    )}
                    <RightOutlined className="acct__chev" />
                </button>
                <button type="button" className="acct__item" onClick={choose(onSettings)}>
                    <span className="acct__icon">
                        <SettingOutlined />
                    </span>
                    <span className="acct__label">
                        Settings
                        <span className="acct__hint">Password and details</span>
                    </span>
                    <RightOutlined className="acct__chev" />
                </button>
            </div>

            <div className="acct__theme">
                <span className="acct__theme-label">Theme</span>
                <div className="acct__seg" role="group" aria-label="Theme">
                    <button
                        type="button"
                        className={`acct__seg-btn${isDarkMode ? "" : " is-on"}`}
                        aria-pressed={!isDarkMode}
                        onClick={() => onThemeChange(false)}
                    >
                        <SunOutlined /> Light
                    </button>
                    <button
                        type="button"
                        className={`acct__seg-btn${isDarkMode ? " is-on" : ""}`}
                        aria-pressed={isDarkMode}
                        onClick={() => onThemeChange(true)}
                    >
                        <MoonOutlined /> Dark
                    </button>
                </div>
            </div>

            <div className="acct__foot">
                <button type="button" className="acct__item acct__item--out" onClick={choose(onLogout)}>
                    <span className="acct__icon">
                        <LogoutOutlined />
                    </span>
                    <span className="acct__label">Log out</span>
                </button>
            </div>
        </div>
    );

    return (
        <Dropdown
            open={open}
            onOpenChange={setOpen}
            trigger={["click"]}
            placement="bottomRight"
            popupRender={() => panel}
        >
            <button
                ref={triggerRef}
                type="button"
                className={`brfc-head__me${compact ? "" : " brfc-head__me--chip"}`}
                aria-label={`${name}, account menu`}
                aria-expanded={open}
                aria-haspopup="dialog"
            >
                <Avatar className="brfc-head__avatar" src={image || undefined} alt="" size={compact ? 36 : 34}>
                    {initialsOf(name)}
                </Avatar>
                {!compact && (
                    <>
                        <span className="brfc-head__me-text">
                            <span className="brfc-head__me-name">{name}</span>
                            {/* The top role and a count, as on the sidebar card; the panel lists them all. */}
                            <span className="brfc-head__me-role">
                                {primaryRole ? roleMeta(primaryRole).label : "Member"}
                                {sortedRoles.length > 1 && (
                                    <span className="brfc-head__me-more"> +{sortedRoles.length - 1}</span>
                                )}
                            </span>
                        </span>
                        <DownOutlined className={`brfc-head__chev${open ? " is-open" : ""}`} />
                    </>
                )}
            </button>
        </Dropdown>
    );
}
