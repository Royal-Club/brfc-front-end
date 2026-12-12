import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import PerformanceTrend, { niceStep } from "./PerformanceTrend";
import { loaded } from "./testFixtures";

const mockTrend = jest.fn();
jest.mock("../../state/features/points/pointsSlice", () => ({
    useGetPointsTrendQuery: (...args: unknown[]) => mockTrend(...args),
}));

const TREND = [
    { month: "2026-10", matches: 12, points: 241, goals: 17, assists: 8, motm: 6 },
    { month: "2026-11", matches: 11, points: 214, goals: 15, assists: 6, motm: 6 },
    { month: "2026-12", matches: 6, points: 228, goals: 14, assists: 3, motm: 1 },
];

/** The screen-reader table: its column names, then each month's values. */
const table = () => {
    const rows = within(screen.getByRole("table")).getAllByRole("row");
    return {
        columns: within(rows[0]).getAllByRole("columnheader").map((th) => th.textContent),
        values: rows.slice(1).map((row) => within(row).getAllByRole("cell").map((td) => td.textContent)),
    };
};

beforeEach(() => {
    mockTrend.mockReset();
    mockTrend.mockReturnValue(loaded(TREND));
});

describe("niceStep", () => {
    it("picks a round step for about four gridlines", () => {
        expect(niceStep(228)).toBe(100);
        expect(niceStep(14)).toBe(5);
        expect(niceStep(3)).toBe(1);
        expect(niceStep(0)).toBe(1);
    });
});

describe("PerformanceTrend", () => {
    it("shows goals, assists and points over the six months ending with the month on show, the latest points named", () => {
        render(<PerformanceTrend month="2026-12" />);

        expect(mockTrend).toHaveBeenCalledWith({ to: "2026-12", months: 6 });
        const chips = within(screen.getByRole("group", { name: "Lines shown" }));
        for (const name of ["Goals", "Assists", "Points"]) {
            expect(chips.getByRole("button", { name })).toHaveAttribute("aria-pressed", "true");
        }
        expect(screen.getByText("Points: 228")).toBeInTheDocument();
        expect(table()).toEqual({
            columns: ["Month", "Goals", "Assists", "Points", "Matches"],
            values: [
                ["17", "8", "241", "12"],
                ["15", "6", "214", "11"],
                ["14", "3", "228", "6"],
            ],
        });
    });

    it("turns lines off and on, keeping at least one", () => {
        render(<PerformanceTrend month="2026-12" />);
        const chip = (name: string) => screen.getByRole("button", { name });

        fireEvent.click(chip("Points"));
        expect(chip("Points")).toHaveAttribute("aria-pressed", "false");
        // With points off, the first line left is the one named.
        expect(screen.getByText("Goals: 14")).toBeInTheDocument();
        expect(screen.getByRole("img", { name: /^Goals, Assists per month/ })).toBeInTheDocument();

        fireEvent.click(chip("Goals"));
        fireEvent.click(chip("Assists"));
        expect(chip("Assists")).toHaveAttribute("aria-pressed", "true");
        expect(table().columns).toEqual(["Month", "Assists", "Matches"]);

        // Points comes back in its own place, not at the end.
        fireEvent.click(chip("Points"));
        expect(table().columns).toEqual(["Month", "Assists", "Points", "Matches"]);
        expect(screen.getByText("Points: 228")).toBeInTheDocument();
    });

    it("steps through the months from the keyboard, the tooltip naming every line shown", () => {
        render(<PerformanceTrend month="2026-12" />);
        const chart = screen.getByRole("img", { name: /^Goals, Assists, Points per month, October 2026 to December 2026/ });

        // The tooltip names the month in bold; the screen-reader table names every month anyway.
        fireEvent.keyDown(chart, { key: "ArrowLeft" });
        expect(screen.getByText("November 2026", { selector: "b" })).toBeInTheDocument();
        expect(screen.getByText("11 matches")).toBeInTheDocument();
        expect(screen.getByText(/Goals 15/)).toBeInTheDocument();
        expect(screen.getByText(/Points 214/)).toBeInTheDocument();
        fireEvent.keyDown(chart, { key: "ArrowLeft" });
        expect(screen.getByText("October 2026", { selector: "b" })).toBeInTheDocument();
    });

    it("says when the trend could not be loaded", () => {
        mockTrend.mockReturnValue({ data: undefined, isLoading: false, isError: true });
        render(<PerformanceTrend month="2026-12" />);
        expect(screen.getByText("Couldn't load the trend.")).toBeInTheDocument();
    });
});
