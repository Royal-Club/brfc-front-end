import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Typography, Spin } from "antd";
import {
    WalletOutlined,
    ArrowDownOutlined,
    ArrowUpOutlined,
    SwapOutlined,
    RiseOutlined,
    InboxOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import AntTitle from "antd/es/typography/Title";
import { useGetMyCashInHandQuery } from "../../../state/features/account/myCashInHandSlice";
import CashTransferModal from "./CashTransferModal";
import PendingHandovers from "./PendingHandovers";
import { CashMovement } from "../../../interfaces/IMyCashInHand";
import { fmtMoney } from "../../../utils/acFormat";
import useIsMobile from "../../../hooks/useIsMobile";
import "../../../theme/clubTable.css";
import "./MyCashInHand.css";

const { Text } = Typography;

/** How many movements show at first, and how many more each "Show more" adds. */
const PAGE_SIZE = 15;

type Filter = "all" | "in" | "out";

/** Taka sign in front of a figure, a step quieter than the figure itself. */
const Money = ({ value }: { value: number }) => (
    <>
        <span className="mc-cur">৳</span>
        {fmtMoney(value)}
    </>
);

/** A figure with its sign spelled out, coloured by direction. */
const SignedMoney = ({ value }: { value: number }) => (
    <span className={value < 0 ? "mc-neg" : value > 0 ? "mc-pos" : undefined}>
        {value > 0 ? "+" : value < 0 ? "−" : ""}
        <Money value={Math.abs(value)} />
    </span>
);

/** A balance: unsigned when positive, with a minus in front and in red when it is not. */
const Balance = ({ value }: { value: number }) => (
    <span className={value < 0 ? "mc-neg" : undefined}>
        {value < 0 && "−"}
        <Money value={Math.abs(value)} />
    </span>
);

interface MovementKind {
    label: string;
    icon: ReactNode;
    tone: "in" | "out" | "transfer";
}

/**
 * What a movement was, read from its voucher. Codes start with the voucher type's alias (see
 * V11__create_and_insert_ac_voucher_types.sql): RV a receipt, PV a payment, TV a transfer between
 * accounts, which for a cash account is a handover. Anything else falls back to its direction.
 */
const kindOf = (movement: CashMovement): MovementKind => {
    const prefix = (movement.voucherCode ?? "").slice(0, 2).toUpperCase();
    const isIn = (movement.in ?? 0) - (movement.out ?? 0) >= 0;
    if (prefix === "TV") {
        return { label: isIn ? "Handover received" : "Handed over", icon: <SwapOutlined />, tone: "transfer" };
    }
    if (isIn) {
        return { label: prefix === "RV" ? "Collection" : "Received", icon: <ArrowDownOutlined />, tone: "in" };
    }
    return { label: prefix === "PV" ? "Bill paid" : "Paid out", icon: <ArrowUpOutlined />, tone: "out" };
};

interface Entry {
    movement: CashMovement;
    /** In less out. */
    net: number;
    /** What the account held straight after this entry. */
    balanceAfter: number;
}

function MyCashInHand() {
    const isMobile = useIsMobile(768);

    const { data, isLoading, refetch } = useGetMyCashInHandQuery();
    const [isTransferOpen, setTransferOpen] = useState(false);
    const [filter, setFilter] = useState<Filter>("all");
    const [shown, setShown] = useState(PAGE_SIZE);
    const cash = data?.content;
    const balance = cash?.balance ?? 0;

    /*
     * The balance after each entry, walked back from today's. The server sends the newest entries
     * first in a strict order (voucher date, then id) and its balance is the sum of every entry on
     * the account, so the figure after the newest is the balance itself and each older one is the
     * next figure less what that entry changed. That is what a custodian lines up against a count.
     */
    const entries = useMemo<Entry[]>(() => {
        let running = balance;
        return (cash?.movements ?? []).map((movement) => {
            const net = (movement.in ?? 0) - (movement.out ?? 0);
            const entry = { movement, net, balanceAfter: running };
            running -= net;
            return entry;
        });
    }, [cash, balance]);

    const totalIn = entries.reduce((sum, e) => sum + (e.movement.in ?? 0), 0);
    const totalOut = entries.reduce((sum, e) => sum + (e.movement.out ?? 0), 0);
    const oldest = entries.length ? entries[entries.length - 1].movement.date : null;

    const counts = {
        all: entries.length,
        in: entries.filter((e) => e.net > 0).length,
        out: entries.filter((e) => e.net < 0).length,
    };

    const filtered = useMemo(
        () => entries.filter((e) => (filter === "in" ? e.net > 0 : filter === "out" ? e.net < 0 : true)),
        [entries, filter]
    );
    const visible = filtered.slice(0, shown);

    // Consecutive entries on the same day share a heading.
    const days = useMemo(() => {
        const groups: { date: string; entries: Entry[]; net: number }[] = [];
        for (const entry of visible) {
            const date = entry.movement.date ?? "";
            const last = groups[groups.length - 1];
            if (last && last.date === date) {
                last.entries.push(entry);
                last.net += entry.net;
            } else {
                groups.push({ date, entries: [entry], net: entry.net });
            }
        }
        return groups;
    }, [visible]);

    const changeFilter = (next: Filter) => {
        setFilter(next);
        setShown(PAGE_SIZE);
    };

    const header = (subtitle: string) => (
        <>
            <div className="brfc-page-header">
                <AntTitle level={2} style={{ margin: 0, lineHeight: 1.1, fontSize: isMobile ? 22 : undefined }}>
                    My Cash in Hand
                </AntTitle>
                <Text type="secondary">{subtitle}</Text>
            </div>
            <div className="brfc-gold-divider" />
        </>
    );

    if (isLoading) {
        return (
            <div className="brfc-page" style={{ padding: isMobile ? "12px 0" : "4px 0" }}>
                <div style={{ display: "flex", justifyContent: "center", padding: 64 }}>
                    <Spin size="large" />
                </div>
            </div>
        );
    }

    // Most members hold no club cash, so this is the ordinary case rather than an error.
    if (!cash?.custodian) {
        return (
            <div className="brfc-page" style={{ padding: isMobile ? "12px 0" : "4px 0" }}>
                {header("A running balance for members who hold the club's cash")}
                <section className="mc-panel">
                    <div className="mc-empty">
                        <span className="mc-empty__icon">
                            <WalletOutlined />
                        </span>
                        <span className="mc-empty__title">You are not holding club cash</span>
                        <span>
                            This page shows a running balance for members the club has made an accountant.
                        </span>
                    </div>
                </section>
            </div>
        );
    }

    return (
        <div className="brfc-page" style={{ padding: isMobile ? "12px 0" : "4px 0" }}>
            {header("The club's money you are holding, and every entry behind it")}

            {/* What you should be able to count */}
            <section className="mc-panel mc-hero">
                <div className="mc-hero__top">
                    <span className="mc-hero__icon" aria-hidden>
                        <WalletOutlined />
                    </span>
                    <div className="mc-hero__main">
                        <div className="mc-kicker">Cash in hand</div>
                        <div className={`mc-hero__balance${balance < 0 ? " is-negative" : ""}`}>
                            {balance < 0 && "−"}
                            <Money value={Math.abs(balance)} />
                        </div>
                        <div className="mc-hero__acct">
                            {cash.accountName} · <span className="mc-code">{cash.accountCode}</span>
                        </div>
                    </div>
                    <button type="button" className="mc-btn mc-btn--gold" onClick={() => setTransferOpen(true)}>
                        <SwapOutlined /> Hand over cash
                    </button>
                </div>

                {balance < 0 && (
                    <div className="mc-hero__warn">
                        More has been recorded as paid out of this account than was ever recorded into it.
                        Cash in hand cannot really be negative, so an entry is missing or wrong.
                    </div>
                )}

                {entries.length > 0 && (
                    <>
                        <div className="mc-hero__stats">
                            <div className="mc-stat mc-stat--in">
                                <span className="mc-stat__icon" aria-hidden>
                                    <ArrowDownOutlined />
                                </span>
                                <div className="mc-stat__text">
                                    <div className="mc-stat__label">Received</div>
                                    <div className="mc-stat__value">
                                        <Money value={totalIn} />
                                    </div>
                                </div>
                            </div>
                            <div className="mc-stat mc-stat--out">
                                <span className="mc-stat__icon" aria-hidden>
                                    <ArrowUpOutlined />
                                </span>
                                <div className="mc-stat__text">
                                    <div className="mc-stat__label">Paid out</div>
                                    <div className="mc-stat__value">
                                        <Money value={totalOut} />
                                    </div>
                                </div>
                            </div>
                            <div className="mc-stat mc-stat--net">
                                <span className="mc-stat__icon" aria-hidden>
                                    <RiseOutlined />
                                </span>
                                <div className="mc-stat__text">
                                    <div className="mc-stat__label">Net change</div>
                                    <div className="mc-stat__value">
                                        <SignedMoney value={totalIn - totalOut} />
                                    </div>
                                </div>
                            </div>
                        </div>
                        {/* The three figures cover only the entries listed below, so they need not add
                            up to the balance, which counts every entry ever made. */}
                        <div className="mc-hero__note">
                            Covers your last {entries.length} {entries.length === 1 ? "entry" : "entries"}
                            {oldest && <>, since {dayjs(oldest).format("DD MMM YYYY")}</>}. The balance
                            above counts every entry.
                        </div>
                    </>
                )}
            </section>

            <PendingHandovers />

            {/* Every entry behind the balance */}
            <section className="mc-panel mc-moves">
                <header className="mc-panel__head mc-moves__head">
                    <div>
                        <div className="mc-kicker">Recent movements</div>
                        <div className="mc-sub">
                            Every collection you took in, every bill you settled and every handover.
                        </div>
                    </div>
                    {entries.length > 0 && (
                        <div className="mc-filter" role="group" aria-label="Show movements">
                            {(
                                [
                                    ["all", "All"],
                                    ["in", "Received"],
                                    ["out", "Paid out"],
                                ] as [Filter, string][]
                            ).map(([value, label]) => (
                                <button
                                    key={value}
                                    type="button"
                                    className="mc-filter__btn"
                                    aria-pressed={filter === value}
                                    onClick={() => changeFilter(value)}
                                >
                                    {label}
                                    <span className="mc-filter__n">{counts[value]}</span>
                                </button>
                            ))}
                        </div>
                    )}
                </header>

                {filtered.length === 0 ? (
                    <div className="mc-empty">
                        <span className="mc-empty__icon">
                            <InboxOutlined />
                        </span>
                        {entries.length === 0
                            ? "Nothing recorded against your account yet"
                            : "Nothing of this kind in your recent entries"}
                    </div>
                ) : (
                    <>
                        <div className="mc-cols" aria-hidden>
                            <span className="mc-cols__amount">Amount</span>
                            <span className="mc-cols__balance">Balance after</span>
                        </div>

                        {days.map((day) => (
                            <div key={day.date} className="mc-day">
                                <div className="mc-day__head">
                                    <span>{day.date ? dayjs(day.date).format("ddd, DD MMM YYYY") : "No date"}</span>
                                    {/* A day's total only says something new when the day has more
                                        than one entry. */}
                                    {day.entries.length > 1 && (
                                        <span className="mc-day__net">
                                            <SignedMoney value={day.net} />
                                        </span>
                                    )}
                                </div>
                                <ul className="mc-day__list">
                                    {day.entries.map(({ movement, net, balanceAfter }) => {
                                        const kind = kindOf(movement);
                                        return (
                                            <li
                                                key={`${movement.voucherId}-${movement.voucherCode}-${net}-${balanceAfter}`}
                                                className={`mc-move mc-move--${kind.tone}`}
                                            >
                                                <span className="mc-move__icon" aria-hidden>
                                                    {kind.icon}
                                                </span>
                                                <div className="mc-move__main">
                                                    <div className="mc-move__title">
                                                        {kind.label}
                                                        <span className="mc-code">{movement.voucherCode}</span>
                                                    </div>
                                                    {movement.narration && (
                                                        <div className="mc-move__note">{movement.narration}</div>
                                                    )}
                                                </div>
                                                <div className="mc-move__amount">
                                                    <span className="mc-move__value">
                                                        <SignedMoney value={net} />
                                                    </span>
                                                    <span className="mc-move__bal">
                                                        <span className="mc-move__bal-label">Balance</span>
                                                        <Balance value={balanceAfter} />
                                                    </span>
                                                </div>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </div>
                        ))}

                        <div className="mc-moves__foot">
                            <span>
                                Showing {visible.length} of {filtered.length}
                            </span>
                            {filtered.length > visible.length && (
                                <button
                                    type="button"
                                    className="mc-btn mc-btn--ghost"
                                    onClick={() => setShown((n) => n + PAGE_SIZE)}
                                >
                                    Show {Math.min(PAGE_SIZE, filtered.length - visible.length)} more
                                </button>
                            )}
                        </div>
                    </>
                )}
            </section>

            <CashTransferModal open={isTransferOpen} onClose={() => setTransferOpen(false)} onDone={refetch} />
        </div>
    );
}

export default MyCashInHand;
