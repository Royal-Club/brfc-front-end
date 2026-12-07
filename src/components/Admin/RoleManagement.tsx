import React, { useMemo, useState } from "react";
import { Alert, Button, Input, Modal, Select, Skeleton, Switch, Tooltip, Typography, message } from "antd";
import {
    CloseOutlined,
    EditOutlined,
    LockOutlined,
    SafetyCertificateOutlined,
    SearchOutlined,
    WarningOutlined,
} from "@ant-design/icons";
import { useSelector } from "react-redux";
import { selectLoginInfo } from "../../state/slices/loginInfoSlice";
import { useGetPlayersQuery } from "../../state/features/player/playerSlice";
import {
    useAssignRolesMutation,
    useGetAssignableCashAccountsQuery,
    useGetRolesQuery,
} from "../../state/features/roles/rolesSlice";
import IPlayer from "../../interfaces/IPlayer";
import PlayerAvatar from "../Util/PlayerAvatar";
import { toAbsolutePlayerPhotoUrl } from "../../utils/playerPhotoUtils";
import { fmtMoney } from "../../utils/acFormat";
import { HeroStat } from "../CommonAtoms/ClubUI";
import "./RoleManagement.css";

const { Text } = Typography;

interface RoleMeta {
    label: string;
    color: string;
    /** What the role lets someone do. Only the roles the server checks have one. */
    hint: string;
    /** Display order, most access first. */
    rank: number;
}

const ROLE_META: Record<string, RoleMeta> = {
    SUPERADMIN: { label: "Super admin", color: "#E0736B", rank: 0, hint: "Full access, including this page and club cash accounts." },
    ADMIN: { label: "Admin", color: "#E8955A", rank: 1, hint: "Club management: players, finance, tournaments, venues." },
    COORDINATOR: { label: "Coordinator", color: "#6E9BFF", rank: 2, hint: "Runs tournaments and matchday: fixtures, teams, resources." },
    ACCOUNTANT: { label: "Accountant", color: "#3DBE74", rank: 3, hint: "Holds club cash in a named account and records money in and out." },
    TEAM_OWNER: { label: "Team owner", color: "#B48CF2", rank: 4, hint: "Bids for players in the auction." },
    PLAYER: { label: "Player", color: "#8792A8", rank: 9, hint: "Club membership itself. Everyone keeps this one." },
};

/** Roles that give access beyond playing and the auction. */
const STAFF_ROLES = ["SUPERADMIN", "ADMIN", "COORDINATOR", "ACCOUNTANT"];

/** A role the club added for its own bookkeeping: shown by name, ranked after the known ones. */
const roleMeta = (name: string): RoleMeta =>
    ROLE_META[name] ?? {
        label: name.charAt(0) + name.slice(1).toLowerCase().replace(/_/g, " "),
        color: "#5BB5C9",
        rank: 5,
        hint: "",
    };

const byRank = (a: { name: string }, b: { name: string }) =>
    roleMeta(a.name).rank - roleMeta(b.name).rank || a.name.localeCompare(b.name);

/** The rank of the most senior role someone holds, for sorting staff to the top. */
const topRank = (member: IPlayer) => Math.min(9, ...(member.roles ?? []).map(role => roleMeta(role.name).rank));

const initials = (name?: string) =>
    (name ?? "")
        .split(" ")
        .map(part => part[0])
        .join("")
        .toUpperCase()
        .substring(0, 2);

const RolePill: React.FC<{ name: string }> = ({ name }) => {
    const meta = roleMeta(name);
    return (
        <span
            className="rm-pill"
            style={{ color: meta.color, background: `${meta.color}1F`, borderColor: `${meta.color}59` }}
            title={meta.hint || undefined}
        >
            {meta.label}
        </span>
    );
};

export default function RoleManagement() {
    const loginInfo = useSelector(selectLoginInfo);
    const isSuperAdmin = loginInfo.roles.includes("SUPERADMIN");
    const myId = Number(loginInfo.userId);
    const [messageApi, messageContext] = message.useMessage();
    const [modalApi, modalContext] = Modal.useModal();

    // Who holds what comes from the players list rather than /roles/players/all-with-roles:
    // both carry the roles, but that one is superadmin-only and this one is readable by any
    // signed-in member, and it brings the photos with it.
    const { data: playersData, isLoading, isError, refetch: refetchPlayers } = useGetPlayersQuery();
    const { data: rolesData } = useGetRolesQuery();
    // The cash accounts and the assignment itself are superadmin-only on the server, so a
    // read-only viewer never fires them.
    const { data: cashAccountsData } = useGetAssignableCashAccountsQuery(undefined, {
        skip: !isSuperAdmin,
    });
    const [assignRoles, { isLoading: isSaving }] = useAssignRolesMutation();

    const [search, setSearch] = useState("");
    const [roleFilter, setRoleFilter] = useState<string>("ALL");
    const [editing, setEditing] = useState<IPlayer | null>(null);
    const [selectedRoles, setSelectedRoles] = useState<number[]>([]);
    // undefined sends no selection, which the server reads as "keep the account they hold, or open
    // one if they hold none".
    const [selectedCashAccount, setSelectedCashAccount] = useState<number | undefined>(undefined);

    const members = useMemo(() => playersData?.content ?? [], [playersData]);
    const roles = useMemo(() => [...(rolesData?.content ?? [])].sort(byRank), [rolesData]);
    const cashAccounts = useMemo(() => cashAccountsData?.content ?? [], [cashAccountsData]);

    const roleByName = (name: string) => roles.find(r => r.name === name);
    const playerRoleId = roleByName("PLAYER")?.id;
    const superAdminRoleId = roleByName("SUPERADMIN")?.id;

    /** Holder count per role name, including roles nobody holds yet. */
    const roleCounts = useMemo(() => {
        const counts: Record<string, number> = {};
        roles.forEach(role => {
            counts[role.name] = 0;
        });
        members.forEach(member => {
            member.roles?.forEach(role => {
                counts[role.name] = (counts[role.name] ?? 0) + 1;
            });
        });
        return counts;
    }, [members, roles]);

    const staffCount = useMemo(
        () => members.filter(member => member.roles?.some(role => STAFF_ROLES.includes(role.name))).length,
        [members]
    );

    // Active members first, the most senior role at the top, then by name.
    const visibleMembers = useMemo(() => {
        const term = search.trim().toLowerCase();
        return members
            .filter(member => roleFilter === "ALL" || member.roles?.some(role => role.name === roleFilter))
            .filter(
                member =>
                    !term ||
                    member.name?.toLowerCase().includes(term) ||
                    member.email?.toLowerCase().includes(term) ||
                    member.employeeId?.toLowerCase().includes(term)
            )
            .sort(
                (a, b) =>
                    Number(Boolean(b.active)) - Number(Boolean(a.active)) ||
                    topRank(a) - topRank(b) ||
                    (a.name ?? "").localeCompare(b.name ?? "")
            );
    }, [members, roleFilter, search]);

    // ─── Editor ───────────────────────────────────────────────────────────────
    const isEditingSelf = editing?.id === myId;
    const originalRoleIds = useMemo(() => editing?.roles?.map(role => role.id) ?? [], [editing]);
    const heldAccount = editing ? cashAccounts.find(account => account.holderId === editing.id) : undefined;
    const isAccountantSelected = selectedRoles.some(id => roles.find(role => role.id === id)?.name === "ACCOUNTANT");

    const added = selectedRoles.filter(id => !originalRoleIds.includes(id));
    const removed = originalRoleIds.filter(id => !selectedRoles.includes(id));
    // Picking a different account is a change of its own, even with the roles left as they were.
    const accountChanged =
        isAccountantSelected && selectedCashAccount !== undefined && selectedCashAccount !== heldAccount?.id;
    const hasChanges = added.length > 0 || removed.length > 0 || accountChanged;
    const grantsSuperAdmin = superAdminRoleId !== undefined && added.includes(superAdminRoleId);
    // The server refuses to move a custodian off an account that still holds money.
    const strandsBalance = accountChanged && heldAccount !== undefined && Math.abs(heldAccount.balance ?? 0) > 0.005;

    const openEditor = (member: IPlayer) => {
        setEditing(member);
        // Seed PLAYER when older data is missing it. The switch is locked on, so without this a
        // member with no PLAYER role could never be given one, and every save for them would fail
        // the server's "must have at least PLAYER role" check.
        const current = member.roles?.map(role => role.id) ?? [];
        setSelectedRoles(
            playerRoleId !== undefined && !current.includes(playerRoleId) ? [...current, playerRoleId] : current
        );
        // Show the account they already hold, so re-saving does not look like a change.
        setSelectedCashAccount(cashAccounts.find(account => account.holderId === member.id)?.id);
    };

    const closeEditor = () => {
        setEditing(null);
        setSelectedRoles([]);
        setSelectedCashAccount(undefined);
    };

    const toggleRole = (roleId: number, on: boolean) => {
        // PLAYER never leaves the set: the server rejects a save without it.
        if (!on && roleId === playerRoleId) return;
        setSelectedRoles(current => (on ? [...current, roleId] : current.filter(id => id !== roleId)));
    };

    const persist = async () => {
        if (!editing) return;
        try {
            await assignRoles({
                playerRoleMappings: { [editing.id.toString()]: selectedRoles },
                ...(isAccountantSelected && selectedCashAccount !== undefined
                    ? { cashAccountSelections: { [editing.id.toString()]: selectedCashAccount } }
                    : {}),
            }).unwrap();
            messageApi.success(`Roles updated for ${editing.name}.`);
            // The players list carries the roles but no cache tag, so ask for it again.
            refetchPlayers();
            closeEditor();
        } catch {
            // The API layer already shows the server's message; keep the editor open to fix it.
        }
    };

    const save = () => {
        if (!editing || !hasChanges) return;
        if (!grantsSuperAdmin) {
            persist();
            return;
        }
        modalApi.confirm({
            title: `Make ${editing.name} a super admin?`,
            content: "They get full access to the club, including this page and club cash accounts.",
            okText: "Grant super admin",
            okButtonProps: { danger: true },
            onOk: persist,
        });
    };

    // ─── Header ───────────────────────────────────────────────────────────────
    const filterChips = [
        <HeroStat
            key="ALL"
            label="All"
            value={members.length}
            active={roleFilter === "ALL"}
            onClick={() => setRoleFilter("ALL")}
            title="Every member"
        />,
        // Every member holds PLAYER, so filtering by it would show almost everyone. A member missing it is
        // flagged on their row instead.
        ...roles.filter(role => role.name !== "PLAYER").map(role => {
            const meta = roleMeta(role.name);
            return (
                <HeroStat
                    key={role.id}
                    label={meta.label}
                    value={roleCounts[role.name] ?? 0}
                    color={meta.color}
                    active={roleFilter === role.name}
                    onClick={() => setRoleFilter(roleFilter === role.name ? "ALL" : role.name)}
                    title={meta.hint || `Members with the ${meta.label} role`}
                />
            );
        }),
    ];

    const header = (
        // club-hero gives the strip its navy panel and the styling for the controls inside it.
        <section className="club-hero rm-head club-rise">
            <div className="rm-head__id">
                <span className="rm-head__badge" aria-hidden>
                    <SafetyCertificateOutlined />
                </span>
                <div className="rm-head__text">
                    <h1 className="rm-head__title">Role Management</h1>
                    <div className="rm-head__sub">
                        {isSuperAdmin ? (
                            `${members.length} members · ${staffCount} with staff roles`
                        ) : (
                            <>
                                <LockOutlined /> View only. A super admin changes roles.
                            </>
                        )}
                    </div>
                </div>
            </div>
            <div className="rm-head__filters" role="group" aria-label="Filter by role">
                {!isLoading && filterChips}
            </div>
        </section>
    );

    // ─── List ─────────────────────────────────────────────────────────────────
    const filterLabel = roleFilter === "ALL" ? null : roleMeta(roleFilter).label;
    const toolbar = (
        <div className="rm-list__bar">
            <Input
                className="rm-search"
                allowClear
                prefix={<SearchOutlined />}
                placeholder="Search by name, email or ID…"
                value={search}
                onChange={e => setSearch(e.target.value)}
            />
            <span className="rm-list__count">
                {isLoading ? "Loading…" : `${visibleMembers.length} of ${members.length}`}
                {filterLabel && (
                    <button type="button" className="rm-list__clear" onClick={() => setRoleFilter("ALL")}>
                        {filterLabel} <CloseOutlined />
                    </button>
                )}
            </span>
        </div>
    );

    const memberRow = (member: IPlayer) => {
        const isMe = member.id === myId;
        const shownRoles = [...(member.roles ?? [])].filter(role => role.name !== "PLAYER").sort(byRank);
        const hasPlayer = member.roles?.some(role => role.name === "PLAYER");
        return (
            <li key={member.id} className={`rm-row${member.active ? "" : " rm-row--inactive"}`}>
                <div className="rm-row__member">
                    <PlayerAvatar
                        src={toAbsolutePlayerPhotoUrl(member.photoUrl) || undefined}
                        name={member.name}
                        size={36}
                        className="rm-row__avatar"
                    >
                        {initials(member.name)}
                    </PlayerAvatar>
                    <div className="rm-row__who">
                        <div className="rm-row__name-line">
                            <span className="rm-row__name" title={member.name}>
                                {member.name}
                            </span>
                            {isMe && <span className="rm-tag rm-tag--me">You</span>}
                            {!member.active && <span className="rm-tag">Inactive</span>}
                        </div>
                        <div className="rm-row__email" title={member.email}>
                            {member.email}
                            {member.employeeId && <span className="rm-row__id-inline"> · {member.employeeId}</span>}
                        </div>
                    </div>
                </div>
                <div className="rm-row__id">{member.employeeId || "—"}</div>
                <div className="rm-row__roles">
                    {shownRoles.map(role => (
                        <RolePill key={role.id} name={role.name} />
                    ))}
                    {/* Everyone holds PLAYER, so it only shows when it is all they hold, or missing. */}
                    {shownRoles.length === 0 && hasPlayer && <span className="rm-row__plain">Player only</span>}
                    {!hasPlayer && (
                        <Tooltip title="Older data: saving their roles adds it back.">
                            <span className="rm-row__warn">
                                <WarningOutlined /> No Player role
                            </span>
                        </Tooltip>
                    )}
                </div>
                {isSuperAdmin && (
                    <div className="rm-row__action">
                        <Button
                            size="small"
                            className="rm-edit"
                            icon={<EditOutlined />}
                            onClick={() => openEditor(member)}
                            aria-label={`Edit roles for ${member.name}`}
                        >
                            Edit
                        </Button>
                    </div>
                )}
            </li>
        );
    };

    let list: React.ReactNode;
    if (isLoading) {
        list = (
            <ul className="rm-list__rows">
                {Array.from({ length: 6 }).map((_, i) => (
                    <li key={i} className="rm-row rm-row--skeleton">
                        <Skeleton active avatar={{ size: 36 }} title={{ width: "30%" }} paragraph={false} />
                    </li>
                ))}
            </ul>
        );
    } else if (isError) {
        list = (
            <div className="rm-empty">
                <span className="rm-empty__text">Couldn't load the members.</span>
                <button type="button" className="rm-empty__btn" onClick={() => refetchPlayers()}>
                    Try again
                </button>
            </div>
        );
    } else if (visibleMembers.length === 0) {
        const term = search.trim();
        // Say what was looked for, and offer to undo exactly that.
        const [text, action] = term
            ? [
                  filterLabel ? `No ${filterLabel.toLowerCase()}s match "${term}".` : `No members match "${term}".`,
                  filterLabel ? "Clear search and filter" : "Clear search",
              ]
            : filterLabel
              ? [`Nobody holds the ${filterLabel} role yet.`, "Show all members"]
              : ["No members yet.", null];
        list = (
            <div className="rm-empty">
                <span className="rm-empty__text">{text}</span>
                {action && (
                    <button
                        type="button"
                        className="rm-empty__btn"
                        onClick={() => {
                            setSearch("");
                            setRoleFilter("ALL");
                        }}
                    >
                        {action}
                    </button>
                )}
            </div>
        );
    } else {
        list = <ul className="rm-list__rows">{visibleMembers.map(memberRow)}</ul>;
    }

    // ─── Editor modal ─────────────────────────────────────────────────────────
    const roleSwitches = roles.map(role => {
        const meta = roleMeta(role.name);
        const on = selectedRoles.includes(role.id);
        const changed = on !== originalRoleIds.includes(role.id);
        const lock =
            role.id === playerRoleId
                ? { label: "Always on", why: "Player is club membership itself, so it can't be taken away." }
                : isEditingSelf && role.id === superAdminRoleId && on
                  ? {
                        label: "Your own",
                        why: "Removing your own super admin role would lock you out of this page. Ask another super admin.",
                    }
                  : null;
        return (
            <li key={role.id} className={`rm-switch${on ? " is-on" : ""}${changed ? " is-changed" : ""}`}>
                <div className="rm-switch__row">
                    <span className="rm-switch__dot" style={{ background: meta.color }} aria-hidden />
                    <div className="rm-switch__text">
                        <div className="rm-switch__name">
                            {meta.label}
                            {changed && (
                                <span className={`rm-switch__change rm-switch__change--${on ? "add" : "remove"}`}>
                                    {on ? "Adding" : "Removing"}
                                </span>
                            )}
                        </div>
                        {meta.hint && <div className="rm-switch__hint">{meta.hint}</div>}
                    </div>
                    {lock && (
                        <Tooltip title={lock.why}>
                            <span className="rm-switch__lock">
                                <LockOutlined /> {lock.label}
                            </span>
                        </Tooltip>
                    )}
                    <Switch
                        checked={on}
                        disabled={Boolean(lock)}
                        onChange={value => toggleRole(role.id, value)}
                        aria-label={meta.label}
                    />
                </div>

                {role.name === "ACCOUNTANT" && on && (
                    <div className="rm-switch__extra">
                        <label className="rm-switch__label" htmlFor="rm-cash-account">
                            Cash account they hold
                        </label>
                        <Select
                            id="rm-cash-account"
                            allowClear
                            placeholder={
                                heldAccount ? `Keep ${heldAccount.name}` : "Open a new account for them"
                            }
                            value={selectedCashAccount}
                            onChange={value => setSelectedCashAccount(value)}
                            style={{ width: "100%" }}
                            optionLabelProp="label"
                        >
                            {cashAccounts.map(account => {
                                const heldByAnother = account.holderId !== null && account.holderId !== editing?.id;
                                return (
                                    <Select.Option
                                        key={account.id}
                                        value={account.id}
                                        label={account.name}
                                        disabled={heldByAnother}
                                    >
                                        <div className="rm-account">
                                            <span>
                                                {account.name}{" "}
                                                <Text type="secondary" style={{ fontSize: 12 }}>
                                                    {account.code}
                                                </Text>
                                            </span>
                                            <Text type="secondary" style={{ fontSize: 12 }}>
                                                {heldByAnother
                                                    ? `held by ${account.holderName}`
                                                    : `৳ ${fmtMoney(account.balance)}`}
                                            </Text>
                                        </div>
                                    </Select.Option>
                                );
                            })}
                        </Select>
                        <div className="rm-switch__help">
                            Money they collect or pay out moves through this account.
                        </div>
                        {strandsBalance && heldAccount && (
                            <div className="rm-switch__warn">
                                <WarningOutlined /> {heldAccount.name} still holds ৳ {fmtMoney(heldAccount.balance)}.
                                Hand it over with a transfer voucher first, or the change will be refused.
                            </div>
                        )}
                    </div>
                )}
            </li>
        );
    });

    const editor = (
        <Modal
            open={isSuperAdmin && editing !== null}
            onCancel={closeEditor}
            width={540}
            maskClosable={false}
            destroyOnClose
            className="rm-editor"
            title={
                editing && (
                    <div className="rm-editor__head">
                        <PlayerAvatar
                            src={toAbsolutePlayerPhotoUrl(editing.photoUrl) || undefined}
                            name={editing.name}
                            size={40}
                            className="rm-row__avatar"
                        >
                            {initials(editing.name)}
                        </PlayerAvatar>
                        <div className="rm-editor__who">
                            <div className="rm-editor__name">{editing.name}</div>
                            <div className="rm-editor__email">
                                {editing.email}
                                {editing.employeeId ? ` · ${editing.employeeId}` : ""}
                            </div>
                        </div>
                    </div>
                )
            }
            footer={
                <div className="rm-editor__foot">
                    <span className="rm-editor__note">
                        {hasChanges ? "They'll see the change the next time they sign in." : "No changes yet."}
                    </span>
                    <Button onClick={closeEditor}>Cancel</Button>
                    <Button type="primary" loading={isSaving} disabled={!hasChanges} onClick={save}>
                        Save changes
                    </Button>
                </div>
            }
        >
            <ul className="rm-switches" aria-label="Roles">
                {roleSwitches}
            </ul>
            {grantsSuperAdmin && (
                <Alert
                    type="warning"
                    showIcon
                    className="rm-editor__alert"
                    message="Granting super admin: full access to the club, including this page and cash accounts."
                />
            )}
        </Modal>
    );

    return (
        <div className="rm-page">
            {messageContext}
            {modalContext}
            {header}
            <section className={`rm-list club-rise${isSuperAdmin ? " rm-list--manage" : ""}`}>
                {toolbar}
                {list}
            </section>
            {editor}
        </div>
    );
}
