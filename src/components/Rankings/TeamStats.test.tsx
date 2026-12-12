import React from "react";
import { render, screen, within } from "@testing-library/react";
import { IPointBreakdownLine } from "../../state/features/points/pointsTypes";
import TeamStats, { seasonHighlights } from "./TeamStats";
import { loaded, rankingRow } from "./testFixtures";

const mockRankings = jest.fn();
jest.mock("../../state/features/points/pointsSlice", () => ({
    useGetRankingsQuery: (...args: unknown[]) => mockRankings(...args),
}));

const line = (key: string, unitPoints: number, count: number): IPointBreakdownLine => ({
    key,
    label: key,
    unitPoints,
    countsForMotm: false,
    count,
    points: unitPoints * count,
    note: null,
});

const BREAKDOWN = [
    line("PARTICIPATION", 1, 20),
    line("WIN", 3, 5),
    line("DRAW", 1, 2),
    line("CLEAN_SHEET", 2, 3),
    line("GOAL", 3, 14),
    line("ASSIST", 2, 4),
    line("HAT_TRICK", 3, 1),
    line("PENALTY_SAVE", 3, 0),
    line("MOTM", 3, 6),
    line("YELLOW_CARD", -1, 3),
    line("RED_CARD", -3, 1),
    line("OWN_GOAL", -2, 0),
];

describe("seasonHighlights", () => {
    it("counts goals, assists and Men of the Match, with the points each earned", () => {
        const { highlights, rest } = seasonHighlights(BREAKDOWN, 108);
        const by = Object.fromEntries(highlights.map((h) => [h.key, h]));

        expect(highlights.map((h) => h.key)).toEqual(["goals", "assists", "motm"]);
        // A hat-trick's bonus counts with the goals' points, not as more goals.
        expect(by.goals).toMatchObject({ count: 14, points: 42 + 3 });
        expect(by.assists).toMatchObject({ count: 4, points: 8 });
        expect(by.motm).toMatchObject({ count: 6, points: 18 });
        expect(rest).toBe(108 - 45 - 8 - 18);
    });

    it("shows nothing where a rule has no line yet, and never a negative rest", () => {
        const { highlights, rest } = seasonHighlights([line("GOAL", 3, 2)], 4);
        expect(highlights.map((h) => [h.key, h.count, h.points])).toEqual([
            ["goals", 2, 6],
            ["assists", 0, 0],
            ["motm", 0, 0],
        ]);
        expect(rest).toBe(0);
    });
});

describe("TeamStats", () => {
    it("shows the season's total in the ring and its goals, assists and Men of the Match beside it", () => {
        mockRankings.mockReturnValue(
            loaded({
                scope: "SEASON",
                month: null,
                season: "2026",
                timeZone: "Asia/Dhaka",
                matchesCounted: 9,
                breakdown: BREAKDOWN,
                rows: [rankingRow(1, "A", { points: 70 }), rankingRow(2, "B", { points: 38 })],
            }),
        );
        render(<TeamStats season="2026" />);

        expect(mockRankings).toHaveBeenCalledWith({ season: "2026" });
        const panel = screen.getByRole("region", { name: "Team stats, season 2026" });
        expect(within(panel).getByText("108")).toBeInTheDocument();
        expect(within(panel).getByText("Total Points")).toBeInTheDocument();
        const legend = within(panel).getByRole("list", { name: "Season in numbers" });
        expect(within(legend).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
            "Goals14, 45 points",
            "Assists4, 8 points",
            "MOTM6, 18 points",
        ]);
    });

    it("says so when the season can't be loaded", () => {
        mockRankings.mockReturnValue({ data: undefined, isLoading: false, isError: true });
        render(<TeamStats season="2026" />);
        expect(screen.getByText("Couldn't load the season.")).toBeInTheDocument();
    });
});
