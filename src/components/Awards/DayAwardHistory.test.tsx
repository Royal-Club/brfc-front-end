import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { loaded, periodAward, rankingRow } from "../Rankings/testFixtures";
import { RECENT_DAYS } from "./AwardSpotlights";
import DayAwardHistory from "./DayAwardHistory";

const mockPeriods = jest.fn();
jest.mock("../../state/features/points/pointsSlice", () => ({
    useGetPeriodAwardsQuery: (...args: unknown[]) => mockPeriods(...args),
}));

const RAFID = rankingRow(11, "Rafid Hasan", { points: 13, goals: 3, assists: 2, matches: 1 });
const AYAN = rankingRow(12, "Ayan Chowdhury", { points: 9, goals: 1, assists: 0, matches: 2 });
const TANIN = rankingRow(13, "Tanin Ahmed", { points: 9, goals: 1, assists: 0, matches: 2 });

const DAYS = [
    periodAward("DAY", "2026-12-11", "2026-12-11", [RAFID], { decided: false, live: true }),
    periodAward("DAY", "2026-12-04", "2026-12-04", [AYAN, TANIN]),
    periodAward("DAY", "2026-11-27", "2026-11-27", [RAFID]),
];

const rows = () => within(screen.getByRole("region", { name: "Player of the Day award history" })).getAllByRole("listitem");

beforeEach(() => {
    mockPeriods.mockReset();
    mockPeriods.mockReturnValue(loaded(DAYS));
});

describe("DayAwardHistory", () => {
    it("lists the match days latest first, the latest in gold, with the numbers behind each win", () => {
        render(<DayAwardHistory photos={{}} onPlayer={jest.fn()} />);

        expect(mockPeriods).toHaveBeenCalledWith({ period: "DAY", limit: RECENT_DAYS });
        const [latest, joint, older] = rows();
        expect(latest).toHaveClass("is-latest");
        expect(latest).toHaveTextContent("Rafid Hasan");
        expect(latest).toHaveTextContent("3G • 2A • 1M");
        // Points aren't shown beside the numbers, but are read out with them.
        expect(within(latest).getByText("3 goals, 2 assists, 1 match, 13 points")).toHaveClass("rk-sr");
        expect(latest).toHaveTextContent("Fri, 11 Dec 2026");
        expect(latest).toHaveTextContent("Live");
        expect(joint).toHaveTextContent("Ayan Chowdhury & Tanin Ahmed");
        expect(older).not.toHaveClass("is-latest");
    });

    it("opens a winner at the month of their day", () => {
        const onPlayer = jest.fn();
        render(<DayAwardHistory photos={{}} onPlayer={onPlayer} />);
        fireEvent.click(within(rows()[2]).getByRole("button", { name: "Rafid Hasan" }));
        expect(onPlayer).toHaveBeenCalledWith(11, "2026-11");
    });

    it("reaches further back on request, and back again", () => {
        // A full page of recent days: there may be more before them.
        const full = Array.from({ length: RECENT_DAYS }, (_, i) => ({ ...DAYS[i % DAYS.length], firstDay: `2026-10-${10 + i}` }));
        mockPeriods.mockReturnValue(loaded(full));
        render(<DayAwardHistory photos={{}} onPlayer={jest.fn()} />);

        fireEvent.click(screen.getByRole("button", { name: /view all/i }));
        expect(mockPeriods).toHaveBeenLastCalledWith({ period: "DAY", limit: 30 });
        fireEvent.click(screen.getByRole("button", { name: /latest only/i }));
        expect(mockPeriods).toHaveBeenLastCalledWith({ period: "DAY", limit: RECENT_DAYS });
    });

    it("waits for the first completed match day", () => {
        mockPeriods.mockReturnValue(loaded([]));
        render(<DayAwardHistory photos={{}} onPlayer={jest.fn()} />);
        expect(screen.getByText("No completed match day yet.")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /view all/i })).toBeNull();
    });
});
