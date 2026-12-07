import React from "react";
import { Button, Input, Skeleton, Tooltip } from "antd";
import { LeftOutlined, PlusOutlined, RightOutlined, SearchOutlined } from "@ant-design/icons";
import { fmtMoney } from "../../utils/acFormat";
import "./acPages.css";

/*
 * Building blocks shared by the accounting reports and configuration pages: the header strip, the
 * filter chips and search over a list, amounts with their debit or credit side, and the nature
 * pills. Styles live in acPages.css.
 */

// ─── Natures ────────────────────────────────────────────────────────────────

export type NatureType = "ASSET" | "LIABILITY" | "INCOME" | "EXPENSE";

/** The order accountants read them in: the balance sheet, then income and expenditure. */
export const NATURE_ORDER: NatureType[] = ["ASSET", "LIABILITY", "INCOME", "EXPENSE"];

export const NATURE_META: Record<NatureType, { label: string; plural: string; normal: "Dr" | "Cr" }> = {
    ASSET: { label: "Asset", plural: "Assets", normal: "Dr" },
    LIABILITY: { label: "Liability", plural: "Liabilities", normal: "Cr" },
    INCOME: { label: "Income", plural: "Income", normal: "Cr" },
    EXPENSE: { label: "Expense", plural: "Expenses", normal: "Dr" },
};

/** The server sends the enum name ("ASSET"); some screens hold the label ("Asset"). Both resolve. */
export const natureKey = (type?: string | null): NatureType | undefined => {
    const upper = (type ?? "").trim().toUpperCase();
    return (NATURE_ORDER as string[]).includes(upper) ? (upper as NatureType) : undefined;
};

export const TypePill: React.FC<{ type?: string | null; plural?: boolean }> = ({ type, plural }) => {
    const key = natureKey(type);
    if (!key) return <span className="acp-type">{type || "—"}</span>;
    return (
        <span className={`acp-type acp-type--${key.toLowerCase()}`}>
            <span className="acp-type__dot" />
            {plural ? NATURE_META[key].plural : NATURE_META[key].label}
        </span>
    );
};

// ─── Amounts ────────────────────────────────────────────────────────────────

/** Under half a paisa is rounding, not money. */
export const isZero = (value: number) => Math.abs(value) < 0.005;

export const Money: React.FC<{ value?: number | null; className?: string }> = ({ value, className }) => {
    const amount = value ?? 0;
    return (
        <span className={`acp-amt${isZero(amount) ? " acp-zero" : ""}${className ? ` ${className}` : ""}`}>
            <span className="acp-cur">৳</span>
            {fmtMoney(amount)}
        </span>
    );
};

/**
 * A balance the way a ledger prints it: the amount, then which side it sits on. The server sends
 * debits less credits, so a positive balance is a debit one.
 *
 * <p>Given the nature's normal side, a balance on the other side (cash in credit, say) is flagged:
 * it is usually a posting mistake worth a look.
 */
export const Balance: React.FC<{ value?: number | null; normal?: "Dr" | "Cr"; kind?: string }> = ({
    value,
    normal,
    kind,
}) => {
    const amount = value ?? 0;
    if (isZero(amount)) {
        return (
            <span className="acp-amt acp-zero">
                <span className="acp-cur">৳</span>
                {fmtMoney(0)}
                <span className="acp-side" />
            </span>
        );
    }
    const side = amount > 0 ? "Dr" : "Cr";
    const odd = !!normal && side !== normal;
    return (
        <span
            className={`acp-amt${odd ? " acp-odd" : ""}`}
            title={
                odd
                    ? `A ${side === "Dr" ? "debit" : "credit"} balance is unusual for ${kind ?? "this account"}; it normally carries a ${normal === "Dr" ? "debit" : "credit"} one.`
                    : undefined
            }
        >
            <span className="acp-cur">৳</span>
            {fmtMoney(Math.abs(amount))}
            <span className="acp-side">{side}</span>
        </span>
    );
};

/** "Balanced", or how far the debits and credits are apart, for the header. */
export const balanceCheck = (debit: number, credit: number) =>
    isZero(debit - credit)
        ? { label: "Balanced", tone: "good" as const, title: "Debits equal credits." }
        : {
              label: `Off by ৳${fmtMoney(Math.abs(debit - credit))}`,
              tone: "bad" as const,
              title: `Debits are ${debit > credit ? "more" : "less"} than credits by ৳${fmtMoney(Math.abs(debit - credit))}.`,
          };

// ─── Header strip ───────────────────────────────────────────────────────────

export interface AcStat {
    label: string;
    value: React.ReactNode;
    tone?: "good" | "bad" | "gold";
    title?: string;
}

export const AcHead: React.FC<{
    icon: React.ReactNode;
    title: string;
    sub?: React.ReactNode;
    stats?: AcStat[];
    actions?: React.ReactNode;
}> = ({ icon, title, sub, stats, actions }) => (
    <section className="club-hero acp-head club-rise">
        <div className="acp-head__id">
            <span className="acp-head__badge" aria-hidden>
                {icon}
            </span>
            <div className="acp-head__titles">
                <h1 className="acp-head__title">{title}</h1>
                {sub && <div className="acp-head__sub">{sub}</div>}
            </div>
        </div>
        {stats && stats.length > 0 && (
            <dl className="acp-head__stats">
                {stats.map(stat => (
                    <div key={stat.label} className={`acp-kpi${stat.tone ? ` acp-kpi--${stat.tone}` : ""}`} title={stat.title}>
                        <dt>{stat.label}</dt>
                        <dd>{stat.value}</dd>
                    </div>
                ))}
            </dl>
        )}
        {actions && <div className="acp-head__actions">{actions}</div>}
    </section>
);

// ─── List toolbar ───────────────────────────────────────────────────────────

export interface ChipOption<K extends string> {
    key: K;
    label: string;
    /** A count, or a short figure such as "৳96k", in the chip's badge. */
    count?: number | string;
    /** A nature, to colour the chip like its pill. */
    nature?: NatureType;
}

export function FilterChips<K extends string>({
    options,
    value,
    onChange,
    label,
}: {
    options: ChipOption<K>[];
    value: K;
    onChange: (key: K) => void;
    label: string;
}) {
    return (
        <div className="acp-chips" role="group" aria-label={label}>
            {options.map(option => (
                <button
                    key={option.key}
                    type="button"
                    className={`acp-chip${option.nature ? ` acp-type--${option.nature.toLowerCase()}` : ""}${value === option.key ? " is-on" : ""}`}
                    aria-pressed={value === option.key}
                    onClick={() => onChange(option.key)}
                >
                    {option.nature && <span className="acp-type__dot" />}
                    {option.label}
                    {option.count !== undefined && <span className="acp-chip__count">{option.count}</span>}
                </button>
            ))}
        </div>
    );
}

export const SearchBox: React.FC<{ value: string; onChange: (value: string) => void; placeholder: string }> = ({
    value,
    onChange,
    placeholder,
}) => (
    <Input
        className="acp-search"
        allowClear
        prefix={<SearchOutlined />}
        placeholder={placeholder}
        value={value}
        onChange={event => onChange(event.target.value)}
        aria-label={placeholder}
    />
);

/** Case- and space-insensitive "does any of these contain the query". */
export const matchesQuery = (query: string, ...fields: Array<string | number | null | undefined>) => {
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return fields.some(field => String(field ?? "").toLowerCase().includes(needle));
};

/** The year a page is showing, stepped one at a time within the years it has data for. */
export const YearStepper: React.FC<{ year: number; min: number; max: number; onChange: (year: number) => void }> = ({
    year,
    min,
    max,
    onChange,
}) => (
    <div className="acl-year" role="group" aria-label="Year">
        <button
            type="button"
            className="acp-icon-btn"
            aria-label="Previous year"
            disabled={year <= min}
            onClick={() => onChange(year - 1)}
        >
            <LeftOutlined />
        </button>
        <span className="acl-year__value" aria-live="polite">
            {year}
        </span>
        <button type="button" className="acp-icon-btn" aria-label="Next year" disabled={year >= max} onClick={() => onChange(year + 1)}>
            <RightOutlined />
        </button>
    </div>
);

/**
 * The header's "record" button for money that moves through the recorder's own cash: collections
 * go into it, bills come out of it. The server works out the account from who is signed in, so a
 * member holding no club cash can't record, and the button says why instead of failing on submit.
 * Nothing at all for members who can't manage the page.
 */
export const CustodianButton: React.FC<{
    canManage: boolean;
    /** Whether the signed-in member holds a club cash account; undefined while that is loading. */
    custodian: boolean | undefined;
    label: string;
    why: string;
    onClick: () => void;
}> = ({ canManage, custodian, label, why, onClick }) => {
    if (!canManage) return null;
    if (custodian) {
        return (
            <Button type="primary" icon={<PlusOutlined />} onClick={onClick}>
                {label}
            </Button>
        );
    }
    return (
        <Tooltip title={custodian === undefined ? "Checking your cash account…" : why}>
            {/* The span carries the tooltip: a disabled button swallows the hover. */}
            <span>
                <Button type="primary" icon={<PlusOutlined />} disabled>
                    {label}
                </Button>
            </span>
        </Tooltip>
    );
};

// ─── States ─────────────────────────────────────────────────────────────────

export const SkeletonRows: React.FC<{ rows?: number }> = ({ rows = 6 }) => (
    <div>
        {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className="acp-tr acp-tr--skeleton">
                <Skeleton active title={{ width: `${40 + ((i * 13) % 35)}%` }} paragraph={false} />
            </div>
        ))}
    </div>
);

export const EmptyState: React.FC<{ children: React.ReactNode; action?: React.ReactNode }> = ({ children, action }) => (
    <div className="acp-empty">
        <span>{children}</span>
        {action}
    </div>
);

/** Shown when the list itself failed; the API layer has already said why. */
export const ErrorState: React.FC<{ what: string; onRetry: () => void }> = ({ what, onRetry }) => (
    <EmptyState
        action={
            <button type="button" className="acp-btn" onClick={onRetry}>
                Try again
            </button>
        }
    >
        Couldn't load {what}.
    </EmptyState>
);
