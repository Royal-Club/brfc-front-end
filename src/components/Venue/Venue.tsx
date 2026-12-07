import {
    CopyOutlined,
    EditOutlined,
    EnvironmentOutlined,
    ExportOutlined,
    PlusOutlined,
    SearchOutlined,
    WarningOutlined,
} from "@ant-design/icons";
import { Alert, Button, Form, Input, Modal, Skeleton, Tooltip, message } from "antd";
import React, { useMemo, useState } from "react";
import { useSelector } from "react-redux";
import IVenue from "../../interfaces/IVenue";
import { selectLoginInfo } from "../../state/slices/loginInfoSlice";
import {
    useCreateVenueMutation,
    useGetVanuesQuery,
    useUpdateVenueMutation,
} from "../../state/features/vanues/vanuesSlice";
import { useGetTournamentsQuery } from "../../state/features/tournaments/tournamentsSlice";
import { IoTournamentSingleSummaryType } from "../../state/features/tournaments/tournamentTypes";
import { canManageVenues } from "../../utils/roleUtils";
import { formatRelativeDay, getMatchDateParts, serverTime } from "../../utils/matchTime";
import { HeroStat } from "../CommonAtoms/ClubUI";
import "./Venue.css";

type Tournament = IoTournamentSingleSummaryType;
type StatusFilter = "ALL" | "ACTIVE" | "INACTIVE";
type UsageStatus = "loading" | "ready" | "failed";

interface VenueUsage {
    /** Tournaments here that have been played, or are being played now. */
    played: number;
    last?: Tournament;
    next?: Tournament;
}

interface VenueFormValues {
    name: string;
    address: string;
    mapUrl?: string;
}

/** Search only earns its place once the venues no longer fit on one screen. */
const SEARCH_FROM = 7;

/**
 * Address fields predate the dedicated map link, so some already hold a pasted Maps URL rather than a
 * street address.
 */
const isLink = (value?: string): boolean => /^https?:\/\//i.test(value?.trim() ?? "");

/** Tournaments name their venue rather than carry its id; venue names are unique, so match on those. */
const venueKey = (name?: string) => (name ?? "").trim().toLowerCase();

/**
 * Whether a tournament has been played. The backend switches a tournament to inactive the moment it
 * concludes, so `activeStatus` cannot tell played from cancelled: the status can. An inactive
 * tournament still marked upcoming was switched off before it was played, and does not count.
 */
const hasBeenPlayed = (t: Tournament, when: number, now: number) => {
    const status = (t.tournamentStatus || "").toUpperCase();
    if (["CONCLUDED", "COMPLETED", "ONGOING", "ACTIVE"].includes(status)) return true;
    return when <= now && t.activeStatus;
};

/**
 * The link a player taps: the venue's own Google Maps share link, then the address when a link was
 * pasted there instead, and finally a Maps search built from a street address. Mirrors what the backend
 * does for the RSVP email, so both surfaces point at the same place. `exact` is false for the search.
 */
const resolveMap = (venue: IVenue): { url: string; exact: boolean } | undefined => {
    if (venue.mapUrl?.trim()) return { url: venue.mapUrl.trim(), exact: true };
    if (isLink(venue.address)) return { url: venue.address.trim(), exact: true };
    if (venue.address?.trim()) {
        return {
            url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(venue.address.trim())}`,
            exact: false,
        };
    }
    return undefined;
};

/** The street address worth showing; a pasted link is offered as the map button instead. */
const readableAddress = (venue: IVenue) => (isLink(venue.address) ? "" : venue.address?.trim() ?? "");

/** "Tue, 08 Dec" this year, "02 Nov 2025" otherwise. */
const dateLabel = (raw?: string) => {
    const p = getMatchDateParts(raw);
    if (!p) return "";
    return p.year === String(new Date().getFullYear()) ? `${p.weekday}, ${p.day} ${p.month}` : `${p.day} ${p.month} ${p.year}`;
};

// ─── Row ─────────────────────────────────────────────────────────────────────

interface VenueRowProps {
    venue: IVenue;
    usage?: VenueUsage;
    usageStatus: UsageStatus;
    /** The most tournaments any one venue has hosted, to scale the bar against. */
    maxPlayed: number;
    isNextMatchday: boolean;
    canManage: boolean;
    onEdit: () => void;
    onCopy: (url: string) => void;
}

const VenueRow: React.FC<VenueRowProps> = ({
    venue,
    usage,
    usageStatus,
    maxPlayed,
    isNextMatchday,
    canManage,
    onEdit,
    onCopy,
}) => {
    const inactive = !venue.active;
    const address = readableAddress(venue);
    const map = resolveMap(venue);
    const played = usage?.played ?? 0;
    const loading = usageStatus === "loading";

    return (
        <li className={`vn-row${inactive ? " vn-row--inactive" : ""}${isNextMatchday ? " vn-row--next" : ""}`}>
            <div className="vn-row__venue">
                <span className="vn-row__pin" aria-hidden>
                    <EnvironmentOutlined />
                </span>
                <div className="vn-row__title">
                    <div className="vn-row__name-line">
                        <span className="vn-row__name" title={venue.name}>
                            {venue.name}
                        </span>
                        {inactive && <span className="vn-chip">Inactive</span>}
                    </div>
                    {address ? (
                        <div className="vn-row__address" title={address}>
                            {address}
                        </div>
                    ) : canManage ? (
                        // Only a pasted link lands here (the address is required), so ask for the real one.
                        <button type="button" className="vn-row__fix" onClick={onEdit}>
                            <PlusOutlined /> Add a street address
                        </button>
                    ) : null}
                </div>
            </div>

            {usageStatus !== "failed" && (
                <>
                    <div className="vn-cell vn-cell--played" data-label="Played">
                        {loading ? (
                            <span className="vn-cell__dash">…</span>
                        ) : (
                            <>
                                <span className="vn-cell__main">
                                    <span className={`vn-cell__num${played ? "" : " vn-cell__num--zero"}`}>{played}</span>
                                    <span className="vn-cell__unit">{played === 1 ? "tournament" : "tournaments"}</span>
                                </span>
                                {maxPlayed > 0 && (
                                    <span className="vn-bar" aria-hidden>
                                        <span style={{ width: `${(played / maxPlayed) * 100}%` }} />
                                    </span>
                                )}
                            </>
                        )}
                    </div>

                    <div className="vn-cell vn-cell--last" data-label="Last played">
                        {usage?.last ? (
                            <>
                                <span className="vn-cell__main">{dateLabel(usage.last.tournamentDate)}</span>
                                <span className="vn-cell__sub" title={usage.last.name}>
                                    {formatRelativeDay(usage.last.tournamentDate)}
                                </span>
                            </>
                        ) : (
                            <span className="vn-cell__dash">{loading ? "…" : "Not yet"}</span>
                        )}
                    </div>

                    <div className={`vn-cell vn-cell--upcoming${usage?.next ? " vn-cell--next" : ""}`} data-label="Next">
                        {usage?.next ? (
                            <>
                                <span className="vn-cell__main">{dateLabel(usage.next.tournamentDate)}</span>
                                <span className="vn-cell__sub" title={usage.next.name}>
                                    {formatRelativeDay(usage.next.tournamentDate)}
                                </span>
                            </>
                        ) : (
                            <span className="vn-cell__dash">{loading ? "…" : "Not scheduled"}</span>
                        )}
                    </div>
                </>
            )}

            <div className="vn-row__actions">
                {map ? (
                    <>
                        <Tooltip title={map.exact ? "Open the ground in Google Maps" : "Search Google Maps for the address"}>
                            <a
                                className="vn-map"
                                href={map.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                // Phones show the icon alone, so the link names itself.
                                aria-label={`${map.exact ? "Open" : "Find"} ${venue.name} on Google Maps`}
                            >
                                <EnvironmentOutlined />
                                <span className="vn-map__label">{map.exact ? "Open map" : "Find on map"}</span>
                                <ExportOutlined className="vn-map__out" />
                            </a>
                        </Tooltip>
                        <Tooltip title="Copy map link">
                            <button
                                type="button"
                                className="vn-icon-btn"
                                aria-label={`Copy the map link for ${venue.name}`}
                                onClick={() => onCopy(map.url)}
                            >
                                <CopyOutlined />
                            </button>
                        </Tooltip>
                    </>
                ) : (
                    <span className="vn-cell__dash">No location</span>
                )}
                {canManage && (
                    <Tooltip title="Edit venue">
                        <button
                            type="button"
                            className="vn-icon-btn"
                            aria-label={`Edit ${venue.name}`}
                            onClick={onEdit}
                        >
                            <EditOutlined />
                        </button>
                    </Tooltip>
                )}
            </div>
        </li>
    );
};

// ─── Page ────────────────────────────────────────────────────────────────────

function Venue() {
    const loginInfo = useSelector(selectLoginInfo);
    const canManage = canManageVenues(loginInfo.roles);
    const [messageApi, messageContext] = message.useMessage();

    const { data: venuesData, isLoading, isError, refetch } = useGetVanuesQuery();
    // Every tournament, to show how much each ground is used. The page works without them.
    const {
        data: tournamentsData,
        isSuccess: tournamentsLoaded,
        isError: tournamentsFailed,
    } = useGetTournamentsQuery({
        offSet: 0,
        pageSize: 500,
        sortedBy: "tournamentDate",
        sortDirection: "DESC",
    });
    const usageStatus: UsageStatus = tournamentsLoaded ? "ready" : tournamentsFailed ? "failed" : "loading";

    const [createVenue, { isLoading: isCreating }] = useCreateVenueMutation();
    const [updateVenue, { isLoading: isUpdating }] = useUpdateVenueMutation();

    const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
    const [searchText, setSearchText] = useState("");

    const [form] = Form.useForm<VenueFormValues>();
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<IVenue | null>(null);
    const addressValue = Form.useWatch("address", form);
    const mapUrlValue = Form.useWatch("mapUrl", form);

    const venues = useMemo(() => venuesData?.content ?? [], [venuesData]);

    // ─── Usage per venue ──────────────────────────────────────────────────────
    const usage = useMemo(() => {
        const byVenue = new Map<string, VenueUsage>();
        const now = Date.now();
        for (const t of tournamentsData?.content?.tournaments ?? []) {
            const when = serverTime(t.tournamentDate);
            if (!t.venueName || Number.isNaN(when)) continue;
            const key = venueKey(t.venueName);
            const u = byVenue.get(key) ?? { played: 0 };
            if (hasBeenPlayed(t, when, now)) {
                u.played += 1;
                if (!u.last || when > serverTime(u.last.tournamentDate)) u.last = t;
            } else if (t.activeStatus && when > now) {
                if (!u.next || when < serverTime(u.next.tournamentDate)) u.next = t;
            }
            byVenue.set(key, u);
        }
        return byVenue;
    }, [tournamentsData]);

    const { totalPlayed, maxPlayed } = useMemo(() => {
        let total = 0;
        let max = 0;
        for (const u of Array.from(usage.values())) {
            total += u.played;
            max = Math.max(max, u.played);
        }
        return { totalPlayed: total, maxPlayed: max };
    }, [usage]);

    // The soonest tournament still to come, and the ground it is at.
    const nextMatchday = useMemo(() => {
        let tournament: Tournament | undefined;
        for (const u of Array.from(usage.values())) {
            if (u.next && (!tournament || serverTime(u.next.tournamentDate) < serverTime(tournament.tournamentDate))) {
                tournament = u.next;
            }
        }
        if (!tournament) return undefined;
        const key = venueKey(tournament.venueName);
        const venue = venues.find((v) => venueKey(v.name) === key);
        return venue ? { tournament, venue } : undefined;
    }, [usage, venues]);

    // ─── Filters ──────────────────────────────────────────────────────────────
    const counts = useMemo(() => {
        const active = venues.filter((v) => v.active).length;
        return { ALL: venues.length, ACTIVE: active, INACTIVE: venues.length - active };
    }, [venues]);

    const showStatusFilter = counts.INACTIVE > 0;
    const showSearch = venues.length >= SEARCH_FROM;

    // Active grounds first, the busiest at the top.
    const visibleVenues = useMemo(() => {
        const q = showSearch ? searchText.trim().toLowerCase() : "";
        const status = showStatusFilter ? statusFilter : "ALL";
        const playedAt = (v: IVenue) => usage.get(venueKey(v.name))?.played ?? 0;
        return venues
            .filter((v) => status === "ALL" || (status === "ACTIVE" ? v.active : !v.active))
            .filter((v) => !q || v.name.toLowerCase().includes(q) || readableAddress(v).toLowerCase().includes(q))
            .sort(
                (a, b) =>
                    Number(b.active) - Number(a.active) || playedAt(b) - playedAt(a) || a.name.localeCompare(b.name)
            );
    }, [venues, usage, searchText, statusFilter, showSearch, showStatusFilter]);

    const filtersOn = (showSearch && searchText.trim() !== "") || (showStatusFilter && statusFilter !== "ALL");

    // ─── Modal ────────────────────────────────────────────────────────────────
    const openModal = (venue: IVenue | null) => {
        setEditing(venue);
        form.resetFields();
        form.setFieldsValue({
            name: venue?.name ?? "",
            address: venue?.address ?? "",
            mapUrl: venue?.mapUrl ?? "",
        });
        setModalOpen(true);
    };

    const closeModal = () => {
        setModalOpen(false);
        setEditing(null);
    };

    const submit = async () => {
        let values: VenueFormValues;
        try {
            values = await form.validateFields();
        } catch {
            return;
        }
        const body = {
            name: values.name.trim(),
            address: values.address.trim(),
            mapUrl: values.mapUrl?.trim() || null,
        };
        try {
            if (editing) {
                await updateVenue({ id: editing.id, ...body }).unwrap();
                messageApi.success(`${body.name} updated.`);
            } else {
                await createVenue(body).unwrap();
                messageApi.success(`${body.name} added.`);
            }
            closeModal();
        } catch {
            // The API layer already shows the server's message; keep the form open to fix it.
        }
    };

    // A Maps link pasted into the address: offer to move it where it belongs.
    const addressIsLink = isLink(addressValue);
    const moveLinkToMapField = () => {
        form.setFieldsValue({ mapUrl: (addressValue ?? "").trim(), address: "" });
        form.validateFields(["mapUrl"]).catch(() => undefined);
    };

    const copyMapLink = async (url: string) => {
        try {
            await navigator.clipboard.writeText(url);
            messageApi.success("Map link copied.");
        } catch {
            messageApi.error("Couldn't copy the link. Open it and copy it from Google Maps instead.");
        }
    };

    // ─── Hero ─────────────────────────────────────────────────────────────────
    const nextParts = nextMatchday ? getMatchDateParts(nextMatchday.tournament.tournamentDate) : null;
    const nextMap = nextMatchday ? resolveMap(nextMatchday.venue) : undefined;

    const spotlight =
        nextMatchday && nextParts ? (
            <div className="vn-next">
                <div className="vn-next__text">
                    <div className="club-hero__aside-label">Next matchday</div>
                    <div className="vn-next__name" title={nextMatchday.tournament.name}>
                        {nextMatchday.venue.name}
                    </div>
                    <div className="vn-next__when">
                        {nextParts.weekday}, {nextParts.day} {nextParts.month} · {nextParts.time}
                        <span className="vn-next__rel">{formatRelativeDay(nextMatchday.tournament.tournamentDate)}</span>
                    </div>
                </div>
                {nextMap && (
                    <Tooltip title={`Directions to ${nextMatchday.venue.name}`}>
                        <Button
                            size="small"
                            className="vn-next__go"
                            icon={<ExportOutlined />}
                            href={nextMap.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            // A narrow strip shows the icon alone.
                            aria-label={`Directions to ${nextMatchday.venue.name}`}
                        >
                            Directions
                        </Button>
                    </Tooltip>
                )}
            </div>
        ) : null;

    const addButton = canManage ? (
        <Button type="primary" icon={<PlusOutlined />} onClick={() => openModal(null)}>
            Add venue
        </Button>
    ) : null;

    // The ground that has hosted the most tournaments.
    const busiest = useMemo(() => {
        if (maxPlayed === 0) return undefined;
        return venues
            .filter((v) => usage.get(venueKey(v.name))?.played === maxPlayed)
            .sort((a, b) => a.name.localeCompare(b.name))[0];
    }, [venues, usage, maxPlayed]);

    // One strip: title, the figures, then the next matchday and the add button. Filters and search
    // only get a second line once there are enough venues to need them.
    const needsToolbar = showStatusFilter || showSearch;

    const hero = (
        // club-hero gives the strip its navy panel and the glass styling for the controls inside it.
        <section className="club-hero vn-head club-rise">
            <div className="vn-head__id">
                <span className="vn-head__badge" aria-hidden>
                    <EnvironmentOutlined />
                </span>
                <h1 className="vn-head__title">Venues</h1>
            </div>

            <dl className="vn-head__stats">
                <div className="vn-kpi">
                    <dt>Venues</dt>
                    <dd>{isLoading ? "…" : venues.length}</dd>
                </div>
                {usageStatus !== "failed" && (
                    <div className="vn-kpi">
                        <dt>Tournaments played</dt>
                        <dd>{usageStatus === "loading" ? "…" : totalPlayed}</dd>
                    </div>
                )}
                {busiest && (
                    <div className="vn-kpi vn-kpi--wide">
                        <dt>Most played</dt>
                        <dd title={busiest.name}>{busiest.name}</dd>
                    </div>
                )}
            </dl>

            {(spotlight || (!needsToolbar && addButton)) && (
                <div className="vn-head__right">
                    {spotlight}
                    {!needsToolbar && addButton}
                </div>
            )}

            {needsToolbar && (
                <div className="vn-head__toolbar">
                    <div className="vn-head__filters">
                        {showStatusFilter &&
                            (
                                [
                                    { key: "ALL", label: "All" },
                                    { key: "ACTIVE", label: "Active", color: "#43C46F" },
                                    { key: "INACTIVE", label: "Inactive", color: "#8792A8" },
                                ] as { key: StatusFilter; label: string; color?: string }[]
                            ).map((f) => (
                                <HeroStat
                                    key={f.key}
                                    label={f.label}
                                    value={counts[f.key]}
                                    color={f.color}
                                    active={statusFilter === f.key}
                                    onClick={() => setStatusFilter(f.key)}
                                />
                            ))}
                    </div>
                    <div className="vn-head__tools">
                        {showSearch && (
                            <Input
                                className="vn-search"
                                placeholder="Search by name or address…"
                                prefix={<SearchOutlined />}
                                value={searchText}
                                onChange={(e) => setSearchText(e.target.value)}
                                allowClear
                            />
                        )}
                        {addButton}
                    </div>
                </div>
            )}
        </section>
    );

    // ─── Body ─────────────────────────────────────────────────────────────────
    const listClass = `vn-list${canManage ? " vn-list--manage" : ""}${usageStatus === "failed" ? " vn-list--no-usage" : ""}`;
    const listHead = (
        <div className="vn-list__head" aria-hidden>
            <span>Venue</span>
            {usageStatus !== "failed" && (
                <>
                    <span>Played</span>
                    <span>Last played</span>
                    <span>Next</span>
                </>
            )}
            <span />
        </div>
    );

    let body: React.ReactNode;
    if (isLoading) {
        body = (
            <section className={listClass}>
                {listHead}
                {Array.from({ length: 3 }).map((_, i) => (
                    <div key={i} className="vn-row vn-row--skeleton">
                        <Skeleton active avatar={{ shape: "square", size: 34 }} title={{ width: "40%" }} paragraph={false} />
                    </div>
                ))}
            </section>
        );
    } else if (isError) {
        body = (
            <Alert
                type="error"
                showIcon
                message="Couldn't load venues"
                description="The server didn't respond. Check your connection and try again."
                action={<Button onClick={() => refetch()}>Try again</Button>}
            />
        );
    } else if (visibleVenues.length === 0) {
        body = (
            <div className="vn-empty club-rise">
                <EnvironmentOutlined className="vn-empty__icon" />
                <div className="vn-empty__title">{filtersOn ? "No venues match" : "No venues yet"}</div>
                <div className="vn-empty__text">
                    {filtersOn
                        ? "Try a different search, or clear the filters to see every venue."
                        : canManage
                          ? "Add the first ground so tournaments have somewhere to play."
                          : "Venues will appear here once an admin adds one."}
                </div>
                {filtersOn ? (
                    <Button
                        onClick={() => {
                            setSearchText("");
                            setStatusFilter("ALL");
                        }}
                    >
                        Clear filters
                    </Button>
                ) : (
                    addButton
                )}
            </div>
        );
    } else {
        body = (
            <section className={`${listClass} club-rise`}>
                {listHead}
                <ul className="vn-list__rows">
                    {visibleVenues.map((venue) => (
                        <VenueRow
                            key={venue.id}
                            venue={venue}
                            usage={usage.get(venueKey(venue.name))}
                            usageStatus={usageStatus}
                            maxPlayed={maxPlayed}
                            isNextMatchday={nextMatchday?.venue.id === venue.id}
                            canManage={canManage}
                            onEdit={() => openModal(venue)}
                            onCopy={copyMapLink}
                        />
                    ))}
                </ul>
            </section>
        );
    }

    return (
        <div className="vn-page">
            {messageContext}
            {hero}
            {body}

            <Modal
                title={editing ? "Edit venue" : "Add venue"}
                open={modalOpen}
                onOk={submit}
                onCancel={closeModal}
                okText={editing ? "Save changes" : "Add venue"}
                confirmLoading={isCreating || isUpdating}
                // Keeps the form mounted, so it can be filled in before the modal opens.
                forceRender
                className="vn-modal"
            >
                <Form form={form} layout="vertical" autoComplete="off" requiredMark="optional">
                    <Form.Item
                        label="Venue name"
                        name="name"
                        rules={[
                            { required: true, whitespace: true, message: "Give the venue a name." },
                            { max: 100, message: "Keep the name under 100 characters." },
                            {
                                validator: (_, value?: string) => {
                                    const key = venueKey(value);
                                    const taken =
                                        key && venues.some((v) => v.id !== editing?.id && venueKey(v.name) === key);
                                    return taken
                                        ? Promise.reject(new Error("There's already a venue with this name."))
                                        : Promise.resolve();
                                },
                            },
                        ]}
                    >
                        <Input placeholder="e.g. GreenVill" maxLength={100} />
                    </Form.Item>

                    <Form.Item
                        label="Address"
                        name="address"
                        rules={[
                            { required: true, whitespace: true, message: "Add the street address players should head to." },
                            { max: 255, message: "Keep the address under 255 characters." },
                        ]}
                        extra={
                            addressIsLink ? (
                                <span className="vn-modal__warn">
                                    <WarningOutlined /> This is a link, not an address. Players read this on the venues
                                    page.{" "}
                                    {mapUrlValue?.trim() ? (
                                        "Replace it with the street address."
                                    ) : (
                                        <button type="button" className="vn-modal__fix" onClick={moveLinkToMapField}>
                                            Move it to Google Maps link
                                        </button>
                                    )}
                                </span>
                            ) : undefined
                        }
                    >
                        <Input.TextArea
                            placeholder="Road, area, city"
                            autoSize={{ minRows: 2, maxRows: 4 }}
                            maxLength={255}
                            showCount
                        />
                    </Form.Item>

                    <Form.Item
                        label="Google Maps link"
                        name="mapUrl"
                        rules={[
                            { type: "url", message: "Paste a full link starting with https://" },
                            { max: 500, message: "That link is too long." },
                        ]}
                        extra="In Google Maps, open the ground, tap Share and paste the link. Players get it as a button in the tournament invitation email. Left empty, Maps searches for the address."
                    >
                        <Input placeholder="https://maps.app.goo.gl/…" allowClear />
                    </Form.Item>
                </Form>
            </Modal>
        </div>
    );
}

export default Venue;
