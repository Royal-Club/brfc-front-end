import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import RankTable, { OVERVIEW_COLUMNS, movementOf } from "./RankTable";
import { CATEGORIES, rankFor } from "./pointsUtils";
import { rankingRow } from "./testFixtures";

const ROWS = [
    rankingRow(1, "Golam Sarower", { position: 1, rank: 1, points: 131, matches: 32, goals: 19, motmAwards: 1, previousRank: 3 }),
    rankingRow(2, "Sunipoon", { position: 2, rank: 2, points: 124, matches: 33, goals: 14, assists: 1, previousRank: 1 }),
    rankingRow(3, "Nahid", { position: 3, rank: 3, points: 80, matches: 23, previousRank: 3 }),
    rankingRow(4, "Jim", { position: 4, rank: 4, points: 52, matches: 14, previousRank: null }),
];

const table = (extra: Partial<React.ComponentProps<typeof RankTable>> = {}) =>
    render(<RankTable category={CATEGORIES[0]} rows={rankFor(CATEGORIES[0], ROWS, 0)} photos={{}} onOpen={jest.fn()} {...extra} />);

describe("movementOf", () => {
    it("reads a player's move from their previous rank", () => {
        expect(movementOf(ROWS[0])).toEqual({ kind: "up", by: 2 });
        expect(movementOf(ROWS[1])).toEqual({ kind: "down", by: 1 });
        expect(movementOf(ROWS[2])).toEqual({ kind: "same", by: 0 });
        expect(movementOf(ROWS[3])).toEqual({ kind: "new", by: 0 });
    });
});

describe("RankTable", () => {
    it("shows how far each player moved since the last match day, and reads it out", () => {
        table({ movementSince: "2026-12-09" });

        expect(screen.getByRole("button", { name: /^1\. Golam Sarower: 131 pts, up 2 places since Wed 9 Dec 2026/ })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /Sunipoon: .*down 1 place since/ })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /Nahid: .*no change since/ })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /Jim: .*new since/ })).toBeInTheDocument();
        expect(screen.getByText("New")).toBeInTheDocument();
    });

    it("marks a shared place at the rank, \"=3\", leaving the name alone, and reads it out as joint", () => {
        const level = [
            ROWS[0],
            rankingRow(5, "Amir Hossain", { position: 2, rank: 2, tied: true, points: 17, playingPosition: "RIGHT_BACK" }),
            rankingRow(6, "Kamalesh Roy", { position: 3, rank: 2, tied: true, points: 17 }),
        ];
        render(<RankTable category={CATEGORIES[0]} rows={rankFor(CATEGORIES[0], level, 0)} photos={{}} onOpen={jest.fn()} />);

        const amir = within(screen.getByRole("button", { name: /^Joint 2\. Amir Hossain: 17 pts/ }));
        expect(amir.getByText("=")).toHaveClass("rk-tb__eq");
        // The name stands alone, no tag beside it.
        expect(amir.getByText("Amir Hossain")).toBeInTheDocument();
        expect(amir.queryByText("Level")).toBeNull();
        expect(within(screen.getByRole("button", { name: /^1\. Golam Sarower/ })).queryByText("=")).toBeNull();
    });

    it("notes an order an admin decided under the player's position", () => {
        const decided = [rankingRow(7, "Nahid", { position: 1, rank: 1, points: 20, adminOrder: 1, playingPosition: "RIGHT_BACK" })];
        render(<RankTable category={CATEGORIES[0]} rows={rankFor(CATEGORIES[0], decided, 0)} photos={{}} onOpen={jest.fn()} />);
        expect(screen.getByText("Tie-break")).toHaveAttribute("title", "Level on every rule; an admin decided the order");
        expect(screen.getByText("Right Back")).toContainElement(screen.getByText("Tie-break"));
    });

    it("has no movement column without a match day to compare with", () => {
        table();
        expect(screen.queryByText("+/−")).toBeNull();
        expect(screen.queryByRole("button", { name: /since/ })).toBeNull();
    });

    it("takes the dashboard's leaner columns when given them", () => {
        table({ columns: OVERVIEW_COLUMNS });
        for (const label of ["MP", "G", "A", "MOTM"]) expect(screen.getByText(label)).toBeInTheDocument();
        expect(screen.queryByText("Pts/M")).toBeNull();
        expect(screen.queryByText("CS")).toBeNull();
    });

    it("shows the top of a long table and opens the rest on request", () => {
        table({ limit: 2 });

        expect(screen.getByText("Showing top 2 of 4 players")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Nahid/ })).toBeNull();
        fireEvent.click(screen.getByRole("button", { name: /view full leaderboard/i }));
        expect(screen.getByText("Showing all 4 players")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: /Nahid/ })).toBeInTheDocument();
    });
});
