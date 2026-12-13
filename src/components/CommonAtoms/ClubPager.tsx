import React from "react";
import { LeftOutlined, RightOutlined } from "@ant-design/icons";
// Styles: theme/clubPager.css, loaded once in index.tsx.

/**
 * The page buttons to show: the first, the last, and those either side of the current one, with
 * a gap for each run left out. A gap would hide a single page, so that page is shown instead.
 */
export const pageWindow = (current: number, last: number, span = 1): Array<number | "gap"> => {
  const shown = new Set<number>([1, Math.max(1, last)]);
  for (let page = current - span; page <= current + span; page++) {
    if (page >= 1 && page <= last) shown.add(page);
  }
  const sorted = Array.from(shown).sort((a, b) => a - b);
  const out: Array<number | "gap"> = [];
  sorted.forEach((page, i) => {
    const previous = sorted[i - 1];
    if (previous !== undefined && page - previous === 2) out.push(previous + 1);
    else if (previous !== undefined && page - previous > 2) out.push("gap");
    out.push(page);
  });
  return out;
};

export interface ClubPagerProps {
  /** Names the pager for screen readers, e.g. "Leaderboard pages". */
  label: string;
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
  /** Offered as a choice when given with onPageSize. */
  pageSizes?: number[];
  onPageSize?: (size: number) => void;
  /** What is being paged through, for the count: "players". */
  noun?: string;
}

/**
 * Page buttons in the club's broadcast style: leaning number plates, the current one in gold,
 * with where you are in the list on one side and how many to show a page on the other. Navy in
 * both themes, to sit at the foot of a navy panel.
 */
export default function ClubPager({ label, page, pageSize, total, onPage, pageSizes, onPageSize, noun }: ClubPagerProps) {
  const last = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  return (
    <nav className="cp" aria-label={label}>
      <div className="cp__in">
        <span className="cp-count">
          <b>
            {from}–{to}
          </b>{" "}
          of {total}
          {noun ? ` ${noun}` : ""}
        </span>

        <div className="cp-pages">
          <button
            type="button"
            className="cp-step"
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
            aria-label="Previous page"
          >
            <LeftOutlined />
          </button>
          {pageWindow(page, last).map((entry, i) =>
            entry === "gap" ? (
              <span key={`gap-${i}`} className="cp-gap" aria-hidden>
                …
              </span>
            ) : (
              <button
                key={entry}
                type="button"
                className={`cp-page${entry === page ? " is-on" : ""}`}
                aria-current={entry === page ? "page" : undefined}
                aria-label={`Page ${entry}`}
                onClick={() => onPage(entry)}
              >
                <span>{entry}</span>
              </button>
            )
          )}
          <button
            type="button"
            className="cp-step"
            disabled={page >= last}
            onClick={() => onPage(page + 1)}
            aria-label="Next page"
          >
            <RightOutlined />
          </button>
        </div>

        {pageSizes && onPageSize && (
          <div className="cp-sizes" role="group" aria-label="Per page">
            <span className="cp-sizes__label" aria-hidden>
              Per page
            </span>
            {pageSizes.map((size) => (
              <button
                key={size}
                type="button"
                className={`cp-size${size === pageSize ? " is-on" : ""}`}
                aria-pressed={size === pageSize}
                onClick={() => onPageSize(size)}
              >
                {size}
              </button>
            ))}
          </div>
        )}
      </div>
    </nav>
  );
}
