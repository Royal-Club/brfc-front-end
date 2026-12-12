import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MatchLog, PREVIEW_MATCHES } from "./MatchLog";
import { matchPointsRow } from "./testFixtures";

/** {@code count} matches on one day of {@code month}, newest first. */
const monthOf = (month: string, count: number, firstId: number) =>
    Array.from({ length: count }, (_, i) => matchPointsRow(firstId + i, `${month}-${String(20 - i).padStart(2, "0")}`));

const log = (matches = [...monthOf("2026-12", 4, 1), ...monthOf("2026-06", 4, 10), ...monthOf("2026-02", 3, 20)], onOpenMatch = jest.fn()) =>
    render(<MatchLog matches={matches} emptyText="No completed matches yet." onOpenMatch={onOpenMatch} />);

const rows = () => screen.getAllByRole("button", { expanded: false }).filter((b) => b.classList.contains("rk-log__row"));

describe("MatchLog", () => {
    it("puts the matches under a title for each month with its count, record and points", () => {
        log([
            matchPointsRow(1, "2026-12-08", { totalPoints: 7 }),
            matchPointsRow(2, "2026-12-01", { result: "DRAW", totalPoints: 2 }),
            matchPointsRow(3, "2026-06-23", { result: "LOSS", totalPoints: 1 }),
        ]);

        expect(screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["December 2026", "June 2026"]);
        const december = screen.getByRole("group", { name: "December 2026" });
        expect(december).toHaveTextContent("2 matches");
        expect(december).toHaveTextContent("1 win, 1 draw, 0 losses");
        expect(december).toHaveTextContent("9 pts");
    });

    it("shows the latest whole months and folds the rest behind Show all", () => {
        log();

        expect(PREVIEW_MATCHES).toBe(8);
        expect(rows()).toHaveLength(8);
        expect(screen.queryByRole("heading", { name: "February 2026" })).not.toBeInTheDocument();
        expect(screen.getByText("3 more matches from 1 earlier month")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Show all 11 matches" }));
        expect(rows()).toHaveLength(11);
        expect(screen.getByRole("heading", { name: "February 2026" })).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "Show fewer matches" }));
        expect(rows()).toHaveLength(8);
    });

    it("has nothing to fold when the months fit", () => {
        log(monthOf("2026-12", 3, 1));
        expect(screen.queryByRole("button", { name: /Show all/ })).not.toBeInTheDocument();
    });

    it("opens a match on its point breakdown and leads on to the match", () => {
        const onOpenMatch = jest.fn();
        log(monthOf("2026-12", 2, 41), onOpenMatch);

        const [first] = rows();
        fireEvent.click(first);
        expect(first).toHaveAttribute("aria-expanded", "true");
        const breakdown = screen.getByRole("table");
        expect(within(breakdown).getByRole("row", { name: /Match win/ })).toHaveTextContent("Match win1+3+3");

        fireEvent.click(screen.getByRole("button", { name: "Open the match" }));
        expect(onOpenMatch).toHaveBeenCalledWith(41);

        fireEvent.click(first);
        expect(screen.queryByRole("table")).not.toBeInTheDocument();
    });

    it("says so when there are no matches", () => {
        log([]);
        expect(screen.getByText("No completed matches yet.")).toBeInTheDocument();
        expect(screen.queryByRole("heading", { level: 3 })).not.toBeInTheDocument();
    });
});
