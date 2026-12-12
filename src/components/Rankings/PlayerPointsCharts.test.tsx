import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MonthlyPointsChart } from "./PlayerPointsCharts";
import { currentClubMonth, monthLabel, shiftMonth } from "./pointsUtils";

const now = currentClubMonth();
const month = (back: number) => shiftMonth(now, -back);
const ROWS = [
    { month: month(5), points: 31, matches: 8, motmAwards: 0 },
    { month: month(2), points: 4, matches: 1, motmAwards: 0 },
    { month: now, points: 15, matches: 4, motmAwards: 1 },
];

const labels = () => screen.queryAllByTestId("chart-value").map((v) => v.textContent);

describe("MonthlyPointsChart", () => {
    it("draws a column a month, each as tall as its points against the best month", () => {
        render(<MonthlyPointsChart rows={ROWS} selected={now} onSelect={jest.fn()} />);

        const best = screen.getByRole("button", { name: `${monthLabel(month(5))}: 31 pts · 8 matches · 0 MOTM` });
        const chosen = screen.getByRole("button", { name: `${monthLabel(now)}: 15 pts · 4 matches · 1 MOTM` });
        expect(within(best).getByTestId("chart-bar").style.height).toBe("100%");
        expect(parseFloat(within(chosen).getByTestId("chart-bar").style.height)).toBeCloseTo((15 / 31) * 100, 3);
        expect(chosen).toHaveAttribute("aria-pressed", "true");
        expect(screen.getByRole("button", { name: `${monthLabel(month(1))}: no matches` })).toBeInTheDocument();
    });

    it("writes the number only over the chosen month and the best one", () => {
        const { rerender } = render(<MonthlyPointsChart rows={ROWS} selected={now} onSelect={jest.fn()} />);
        expect(labels()).toEqual(["31", "15"]);

        rerender(<MonthlyPointsChart rows={ROWS} selected={month(5)} onSelect={jest.fn()} />);
        expect(labels()).toEqual(["31"]);
    });

    it("names no best month when nothing has scored", () => {
        render(<MonthlyPointsChart rows={[]} selected={month(3)} onSelect={jest.fn()} />);
        expect(labels()).toEqual(["0"]);
    });

    it("opens a month from its column", () => {
        const onSelect = jest.fn();
        render(<MonthlyPointsChart rows={ROWS} selected={now} onSelect={onSelect} />);

        fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${monthLabel(month(2))}:`) }));
        expect(onSelect).toHaveBeenCalledWith(month(2));
    });
});
