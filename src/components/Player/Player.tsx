import React, { useEffect, useMemo, useState } from "react";
import { Avatar, Button, ConfigProvider, Form, Input, Select, Skeleton, Switch, Upload, message, theme } from "antd";
import type { ThemeConfig } from "antd";
import {
    CameraOutlined,
    CheckOutlined,
    EditOutlined,
    LoadingOutlined,
    ReloadOutlined,
    UndoOutlined,
    UserAddOutlined,
    UserOutlined,
} from "@ant-design/icons";
import { useDispatch, useSelector } from "react-redux";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "react-toastify";

import IPlayer from "../../interfaces/IPlayer";
import { authorizedFetch } from "../../state/api/authorizedFetch";
import { useGetUserProfileQuery, useUpdatePlayerDataMutation } from "../../state/features/auth/authSlice";
import {
    useGetPlayerPositionsQuery,
    usePresignPlayerPhotoUploadMutation,
    useRegisterPlayerMutation,
    useSetPlayerActiveMutation,
} from "../../state/features/player/playerSlice";
import { selectLoginInfo, setEmail, setUsername } from "../../state/slices/loginInfoSlice";
import { club } from "../../theme/clubTheme";
import { compressPlayerPhoto, toAbsolutePlayerPhotoUrl, validatePlayerPhoto } from "../../utils/playerPhotoUtils";
import { GROUP_LABEL, PositionGroup, positionGroup, positionLabel } from "../../utils/playerStatsUtils";
import PositionPitch, { GROUP_COLOR } from "../authPages/PositionPitch";
import "./PlayerForm.css";

interface PlayerValues {
    name: string;
    email: string;
    employeeId: string;
    mobileNo: string;
    skypeId: string;
    /** Undefined while no position is chosen; sent as UNASSIGNED. */
    playingPosition?: string;
    active: boolean;
    gkEligible: boolean;
}

/** The server's "no position" value. The picker shows its placeholder instead. */
const NO_POSITION = "UNASSIGNED";
const LINES: PositionGroup[] = ["GK", "DEF", "MID", "FWD"];

const trimmed = (value?: string | null) => (value ?? "").trim();

const initials = (name?: string) =>
    trimmed(name)
        .split(/\s+/)
        .map((part) => part[0] ?? "")
        .join("")
        .toUpperCase()
        .substring(0, 2);

/** New players start off the roster and in the goalkeeper rotation, as the server registers them. */
const NEW_PLAYER: PlayerValues = {
    name: "",
    email: "",
    employeeId: "",
    mobileNo: "",
    skypeId: "",
    playingPosition: undefined,
    active: false,
    gkEligible: true,
};

const valuesOf = (player: IPlayer): PlayerValues => ({
    name: player.name ?? "",
    email: player.email ?? "",
    employeeId: player.employeeId != null ? String(player.employeeId) : "",
    mobileNo: player.mobileNo ?? "",
    skypeId: player.skypeId ?? "",
    playingPosition:
        player.playingPosition && player.playingPosition !== NO_POSITION ? player.playingPosition : undefined,
    active: Boolean(player.active),
    gkEligible: player.gkEligible !== false,
});

/** Whether the form still says what the server has, ignoring spaces typed around a value. */
const sameValues = (a: Partial<PlayerValues>, b: PlayerValues) =>
    trimmed(a.name) === trimmed(b.name) &&
    trimmed(a.email).toLowerCase() === trimmed(b.email).toLowerCase() &&
    trimmed(a.employeeId) === trimmed(b.employeeId) &&
    trimmed(a.mobileNo) === trimmed(b.mobileNo) &&
    trimmed(a.skypeId) === trimmed(b.skypeId) &&
    (a.playingPosition ?? undefined) === b.playingPosition &&
    Boolean(a.active) === b.active &&
    (a.gkEligible ?? true) === b.gkEligible;

/**
 * The panel is navy in both app themes, so its fields use the dark palette whatever the app is set
 * to. Component tokens are restated because the app's own ConfigProvider sets Input's for light mode.
 */
const PANEL_THEME: ThemeConfig = {
    algorithm: theme.darkAlgorithm,
    token: {
        colorPrimary: club.gold,
        colorTextLightSolid: club.navyDeep,
        colorLink: club.goldSoft,
        colorLinkHover: club.gold,
        colorBgContainer: "#111C35",
        colorBgElevated: club.navySoft,
        colorBorder: "rgba(255, 255, 255, 0.16)",
        colorBorderSecondary: "rgba(255, 255, 255, 0.08)",
        colorText: club.textPrimary,
        colorTextSecondary: "rgba(245, 247, 250, 0.65)",
        colorTextDescription: "rgba(245, 247, 250, 0.62)",
        colorTextPlaceholder: "rgba(245, 247, 250, 0.38)",
        colorFillSecondary: "rgba(255, 255, 255, 0.08)",
        colorFillTertiary: "rgba(255, 255, 255, 0.06)",
        colorFillQuaternary: "rgba(255, 255, 255, 0.04)",
    },
    components: {
        Input: { colorBgContainer: "#111C35", colorBorder: "rgba(255, 255, 255, 0.16)", colorText: club.textPrimary },
        Select: { optionSelectedBg: "rgba(198, 161, 91, 0.2)" },
    },
};

/**
 * Adds a player (/player) or edits one (/players/:id/edit). Admins only: the sidebar link and the
 * Players page button are already hidden from everyone else, and so is the edit route.
 */
export default function Player() {
    const { id } = useParams();
    // Keyed so moving from one player's edit page to another's starts clean.
    return <PlayerPage key={id ?? "new"} id={id} />;
}

function PlayerPage({ id }: { id?: string }) {
    const isEdit = id !== undefined;
    const navigate = useNavigate();
    const location = useLocation();
    const dispatch = useDispatch();
    const loginInfo = useSelector(selectLoginInfo);
    const canManage = loginInfo.roles.includes("ADMIN") || loginInfo.roles.includes("SUPERADMIN");
    const [messageApi, contextHolder] = message.useMessage();
    const [form] = Form.useForm<PlayerValues>();

    const {
        data: playerData,
        isFetching,
        isError,
        refetch,
    } = useGetUserProfileQuery({ id: id ?? "" }, { skip: !isEdit || !canManage, refetchOnMountOrArgChange: true });
    const { data: positionsData } = useGetPlayerPositionsQuery(undefined, { skip: !canManage });
    const [registerPlayer, { isLoading: registering }] = useRegisterPlayerMutation();
    const [updatePlayer, { isLoading: updating }] = useUpdatePlayerDataMutation();
    const [setPlayerActive, { isLoading: switching }] = useSetPlayerActiveMutation();
    const [presignPhoto] = usePresignPlayerPhotoUploadMutation();

    const saved = isEdit ? playerData?.content : undefined;

    // What the form starts from, frozen once the fresh copy arrives so a later refetch can't
    // overwrite what is being typed.
    const [initial, setInitial] = useState<PlayerValues | null>(isEdit ? null : NEW_PLAYER);
    useEffect(() => {
        if (!initial && saved && !isFetching) setInitial(valuesOf(saved));
    }, [initial, saved, isFetching]);

    const [changed, setChanged] = useState(false);
    const [newPhoto, setNewPhoto] = useState<{ key: string; url: string } | null>(null);
    const [uploading, setUploading] = useState(false);
    // Frees the preview's object URL once it is replaced, undone or the page closes.
    useEffect(() => () => {
        if (newPhoto) URL.revokeObjectURL(newPhoto.url);
    }, [newPhoto]);

    const name = Form.useWatch("name", form);
    const email = Form.useWatch("email", form);
    const position = Form.useWatch("playingPosition", form);
    const active = Form.useWatch("active", form) ?? initial?.active ?? false;
    const gkEligible = Form.useWatch("gkEligible", form) ?? initial?.gkEligible ?? true;

    const currentPosition = initial?.playingPosition;
    const positionOptions = useMemo(() => {
        const positions = (positionsData?.content ?? []).filter((option) => option.name !== NO_POSITION);
        // The server lists Center Back twice (CENTER_BACK_1 and _2, the same spot on the pitch), so
        // each label is offered once: the player's own if they have one of them, else the first.
        const keep = new Map<string, string>();
        for (const option of positions) {
            if (!keep.has(option.description) || option.name === currentPosition) {
                keep.set(option.description, option.name);
            }
        }
        const byLine = new Map<PositionGroup, { value: string; label: string }[]>(LINES.map((line) => [line, []]));
        for (const option of positions) {
            if (keep.get(option.description) !== option.name) continue;
            byLine.get(positionGroup(option.name))?.push({ value: option.name, label: option.description });
        }
        return LINES.filter((line) => byLine.get(line)?.length).map((line) => ({
            label: GROUP_LABEL[line],
            title: GROUP_LABEL[line],
            options: byLine.get(line) ?? [],
        }));
    }, [positionsData, currentPosition]);

    const saving = registering || updating || switching;
    const hasChanges = !isEdit || changed || newPhoto !== null;
    const canSave = Boolean(initial) && hasChanges && !uploading && !saving;

    // Back to wherever they came from (the list or a profile); to the list when opened directly.
    const goBack = () => (location.key !== "default" ? navigate(-1) : navigate("/players"));

    const save = async (values: PlayerValues) => {
        if (!initial || !hasChanges) return;
        const details = {
            name: trimmed(values.name),
            email: trimmed(values.email),
            employeeId: trimmed(values.employeeId),
            skypeId: trimmed(values.skypeId),
            playingPosition: values.playingPosition ?? NO_POSITION,
            photoKey: newPhoto?.key,
        };
        try {
            if (!isEdit) {
                await registerPlayer({ ...details, mobileNo: trimmed(values.mobileNo) || undefined }).unwrap();
                // The page closes, so the app-wide toast (where the API errors also show) rather than
                // this page's message.
                toast.success(`${details.name} is added. Switch them on when they join the squad.`);
                navigate("/players");
                return;
            }
            await updatePlayer({
                id: Number(id),
                data: { ...details, mobileNo: trimmed(values.mobileNo), gkEligible: values.gkEligible },
            }).unwrap();
            if (values.active !== initial.active) {
                await setPlayerActive({ id: Number(id), active: values.active }).unwrap();
            }
            // Editing yourself: the top bar and sidebar card show the change straight away.
            if (String(id) === String(loginInfo.userId)) {
                if (details.name !== loginInfo.username) dispatch(setUsername(details.name));
                if (details.email !== loginInfo.email) dispatch(setEmail(details.email));
            }
            toast.success(`${details.name}'s details are saved.`);
            goBack();
        } catch {
            // The API layer already shows the server's reason; leave the form as it is.
        }
    };

    const pickPhoto = async (file: File) => {
        const problem = validatePlayerPhoto(file);
        if (problem) {
            messageApi.error(problem);
            return false;
        }
        setUploading(true);
        try {
            const compressed = await compressPlayerPhoto(file);
            const contentType = file.type === "image/png" ? "image/png" : "image/jpeg";
            const fileName = file.name.replace(/\.[^.]+$/, contentType === "image/png" ? ".png" : ".jpg");
            // The API layer shows why a presign is refused, so that case just stops here.
            const presigned = await presignPhoto({ fileName, contentType }).unwrap().catch(() => null);
            if (!presigned) return false;
            const { key, uploadUrl } = presigned.content;
            const response = await authorizedFetch(uploadUrl, {
                method: "PUT",
                headers: { "Content-Type": contentType },
                body: compressed,
            });
            if (!response.ok) throw new Error("Upload failed");
            setNewPhoto({ key, url: URL.createObjectURL(compressed) });
        } catch {
            messageApi.error("The photo didn't upload. Try again, or pick another picture.");
        } finally {
            setUploading(false);
        }
        return false;
    };

    const header = (
        <header className="club-hero plf-head club-rise">
            <div className="plf-head__id">
                <span className="plf-head__badge" aria-hidden>
                    {isEdit ? <EditOutlined /> : <UserAddOutlined />}
                </span>
                <div className="plf-head__titles">
                    <h1 className="plf-head__title">{isEdit ? "Edit player" : "New player"}</h1>
                    {canManage && (
                        <p className="plf-head__sub">
                            {!isEdit
                                ? "Starts off the roster, and can't sign in until you switch them on."
                                : saved
                                  ? `${saved.name} · ${saved.active ? "on the roster" : "off the roster"}`
                                  : "Loading their details…"}
                        </p>
                    )}
                </div>
            </div>
            {canManage && (
                <div className="plf-head__actions">
                    <Button onClick={goBack}>Cancel</Button>
                    <Button
                        type="primary"
                        icon={<CheckOutlined />}
                        loading={saving}
                        disabled={!canSave}
                        onClick={() => form.submit()}
                    >
                        {isEdit ? "Save changes" : "Add player"}
                    </Button>
                </div>
            )}
        </header>
    );

    if (!canManage) {
        return (
            <div className="plf-page">
                {header}
                <div className="plf-panel plf-panel--note">
                    Only admins can add or edit players. <Link to="/players">Back to players</Link>
                </div>
            </div>
        );
    }

    if (!initial) {
        return (
            <div className="plf-page">
                {header}
                <ConfigProvider theme={PANEL_THEME}>
                    {isError && !isFetching ? (
                        <div className="plf-panel plf-panel--note" role="alert">
                            We couldn't load this player.
                            <Button size="small" icon={<ReloadOutlined />} onClick={() => refetch()}>
                                Try again
                            </Button>
                        </div>
                    ) : (
                        <div className="plf-panel" aria-busy>
                            <div className="plf-card">
                                <Skeleton.Avatar active size={96} />
                                <Skeleton active title={false} paragraph={{ rows: 2, width: ["70%", "50%"] }} />
                            </div>
                            <div className="plf-form">
                                <Skeleton active paragraph={{ rows: 5 }} />
                            </div>
                        </div>
                    )}
                </ConfigProvider>
            </div>
        );
    }

    const photoUrl = newPhoto?.url ?? toAbsolutePlayerPhotoUrl(saved?.photoUrl);
    const shownName = trimmed(name);
    const line = position ? positionGroup(position) : undefined;
    const emailChanged = isEdit && trimmed(email).toLowerCase() !== trimmed(initial.email).toLowerCase();

    let rosterNote = "Plays, pays dues and can be picked for squads.";
    if (initial.active && !active) {
        rosterNote = "Saving takes them off: they can't sign in, and their dues go on hold from this month.";
    } else if (!initial.active && active) {
        rosterNote = "Saving lets them sign in. A hold on their dues stays until you end it from Players.";
    } else if (!active) {
        rosterNote = "Off the roster, so they can't sign in.";
    }

    return (
        <div className="plf-page">
            {contextHolder}
            {header}
            <ConfigProvider theme={PANEL_THEME}>
                <div className="plf-panel">
                    <aside className="plf-card" aria-label="How they appear in the club">
                        <div className="plf-photo">
                            <Avatar size={96} src={photoUrl} className="plf-photo__img">
                                {initials(shownName) || <UserOutlined />}
                            </Avatar>
                            <Upload
                                accept="image/jpeg,image/png,image/webp"
                                showUploadList={false}
                                beforeUpload={pickPhoto}
                                disabled={uploading || saving}
                            >
                                <button
                                    type="button"
                                    className="plf-photo__cam"
                                    aria-label={photoUrl ? "Change photo" : "Add a photo"}
                                    title={photoUrl ? "Change photo" : "Add a photo"}
                                    disabled={uploading || saving}
                                >
                                    {uploading ? <LoadingOutlined /> : <CameraOutlined />}
                                </button>
                            </Upload>
                        </div>

                        <div className="plf-card__who">
                            <strong className={`plf-card__name${shownName ? "" : " is-empty"}`}>
                                {shownName || "Their name"}
                            </strong>
                            <span
                                className="plf-card__pos"
                                style={{ "--g": line ? GROUP_COLOR[line] : undefined } as React.CSSProperties}
                            >
                                {position ? positionLabel(position) : "No position yet"}
                            </span>
                            <div className="plf-chips">
                                <span className={`plf-chip ${active ? "plf-chip--on" : "plf-chip--off"}`}>
                                    {active ? "On the roster" : "Off the roster"}
                                </span>
                                {!gkEligible && <span className="plf-chip">Not in GK rotation</span>}
                            </div>
                        </div>

                        <PositionPitch position={position} />

                        <p className="plf-photo__note">
                            {newPhoto ? (
                                <>
                                    New photo, saved with the player.{" "}
                                    <button type="button" className="plf-link" onClick={() => setNewPhoto(null)}>
                                        <UndoOutlined /> Undo
                                    </button>
                                </>
                            ) : (
                                "Photo: JPG, PNG or WebP, up to 5 MB."
                            )}
                        </p>
                    </aside>

                    <Form<PlayerValues>
                        form={form}
                        name="player-form"
                        layout="vertical"
                        requiredMark="optional"
                        initialValues={initial}
                        onFinish={save}
                        onValuesChange={(_, all) => setChanged(!sameValues(all, initial))}
                        disabled={saving}
                        className="plf-form"
                    >
                        <section className="plf-sec" aria-labelledby="plf-details">
                            <h2 className="plf-sec__title" id="plf-details">
                                Details
                            </h2>
                            <div className="plf-grid">
                                <Form.Item
                                    label="Full name"
                                    name="name"
                                    rules={[{ required: true, whitespace: true, message: "Enter their name." }]}
                                >
                                    <Input maxLength={255} autoComplete="off" />
                                </Form.Item>
                                <Form.Item
                                    label="Email"
                                    name="email"
                                    rules={[
                                        { required: true, message: "Enter their email." },
                                        { type: "email", message: "That doesn't look like an email address." },
                                    ]}
                                    extra={
                                        emailChanged
                                            ? "They'll sign in with this email from now on."
                                            : !isEdit
                                              ? "They sign in with this."
                                              : undefined
                                    }
                                >
                                    <Input type="email" maxLength={255} autoComplete="off" />
                                </Form.Item>
                                <Form.Item
                                    label="Employee ID"
                                    name="employeeId"
                                    rules={[{ required: true, whitespace: true, message: "Enter their employee ID." }]}
                                >
                                    <Input maxLength={255} autoComplete="off" />
                                </Form.Item>
                                <Form.Item label="Mobile" name="mobileNo">
                                    <Input type="tel" inputMode="tel" maxLength={255} placeholder="01XXX-XXXXXX" />
                                </Form.Item>
                                <Form.Item
                                    label="Skype ID"
                                    name="skypeId"
                                    rules={[{ required: true, whitespace: true, message: "Enter their Skype ID." }]}
                                >
                                    <Input maxLength={255} autoComplete="off" />
                                </Form.Item>
                                <Form.Item label="Position" name="playingPosition">
                                    <Select
                                        options={positionOptions}
                                        placeholder="Not decided yet"
                                        showSearch
                                        optionFilterProp="label"
                                        allowClear
                                        loading={!positionsData}
                                    />
                                </Form.Item>
                            </div>
                        </section>

                        {isEdit && (
                            <section className="plf-sec" aria-labelledby="plf-squad">
                                <h2 className="plf-sec__title" id="plf-squad">
                                    Squad
                                </h2>
                                <div className="plf-toggles">
                                    <label className={`plf-toggle${initial.active && !active ? " is-warn" : ""}`}>
                                        <span className="plf-toggle__text">
                                            <strong>On the roster</strong>
                                            <span>{rosterNote}</span>
                                        </span>
                                        <Form.Item name="active" valuePropName="checked" noStyle>
                                            <Switch />
                                        </Form.Item>
                                    </label>
                                    {/* Kept apart from position on purpose: position is the outfield role
                                        someone is listed under, not whether they can go in goal. */}
                                    <label className="plf-toggle">
                                        <span className="plf-toggle__text">
                                            <strong>Goalkeeper rotation</strong>
                                            <span>
                                                {gkEligible
                                                    ? "Can be ranked for a turn in goal."
                                                    : "Listed as 'Not in rotation' in the goalkeeper queue, never ranked for a turn."}
                                            </span>
                                        </span>
                                        <Form.Item name="gkEligible" valuePropName="checked" noStyle>
                                            <Switch />
                                        </Form.Item>
                                    </label>
                                </div>
                            </section>
                        )}

                        {!isEdit && (
                            <p className="plf-after">
                                They get the club's starting password and choose their own the first time they sign in.
                            </p>
                        )}

                        {/* Lets Enter in a field save, as the header button does. */}
                        <button type="submit" className="plf-sr" tabIndex={-1} aria-hidden />
                    </Form>
                </div>
            </ConfigProvider>
        </div>
    );
}
