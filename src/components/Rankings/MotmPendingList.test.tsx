import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { IPendingMotm } from "../../state/features/points/pointsTypes";
import MotmPendingList, { pendingTitle } from "./MotmPendingList";
import { loaded } from "./testFixtures";

const mockPending = jest.fn();
jest.mock("../../state/features/points/pointsSlice", () => ({
    useGetPendingMotmQuery: () => mockPending(),
}));

const pending = (matchId: number, matchOrder: number | null, tiedPlayers: number): IPendingMotm => ({
    matchId,
    // 13:00 UTC is 19:00 in Dhaka.
    matchDate: "2026-12-08T13:00:00",
    tournamentName: "Weekly session",
    matchOrder,
    homeTeamName: "Royal Blue",
    awayTeamName: "Royal Gold",
    tiedPlayers,
});

beforeEach(() => mockPending.mockReset());

describe("MotmPendingList", () => {
    it("stays out of the way while every match has its Man of the Match", () => {
        mockPending.mockReturnValue(loaded([]));
        const { container } = render(<MotmPendingList onOpen={jest.fn()} />);
        expect(container).toBeEmptyDOMElement();
    });

    it("stays out of the way while the list loads", () => {
        mockPending.mockReturnValue({ data: undefined, isLoading: true, isFetching: true, isError: false });
        const { container } = render(<MotmPendingList onOpen={jest.fn()} />);
        expect(container).toBeEmptyDOMElement();
    });

    it("counts the matches waiting for a pick, and lists them with what left them open", () => {
        mockPending.mockReturnValue(loaded([pending(31, 2, 2), pending(35, 5, 4)]));
        render(<MotmPendingList onOpen={jest.fn()} />);

        const button = screen.getByRole("button", { name: "Needs a pick: 2 matches without a Man of the Match" });
        expect(button).toHaveTextContent("Needs a pick2");
        fireEvent.click(button);

        const list = screen.getByRole("list", { name: "Matches waiting for a Man of the Match" });
        const rows = within(list).getAllByRole("listitem");
        expect(rows).toHaveLength(2);
        expect(rows[0]).toHaveTextContent("Match 2 · Royal Blue v Royal Gold");
        expect(rows[0]).toHaveTextContent("Tue, 08 Dec 2026 · 7:00 PM · Weekly session · 2 players level");
        expect(rows[1]).toHaveTextContent("4 players level");
    });

    it("speaks of one match in the singular", () => {
        mockPending.mockReturnValue(loaded([pending(31, 2, 2)]));
        render(<MotmPendingList onOpen={jest.fn()} />);
        expect(screen.getByRole("button", { name: "Needs a pick: 1 match without a Man of the Match" })).toBeInTheDocument();
    });

    it("opens the match picked, where its Man of the Match is chosen", () => {
        mockPending.mockReturnValue(loaded([pending(31, 2, 2), pending(35, 5, 4)]));
        const onOpen = jest.fn();
        render(<MotmPendingList onOpen={onOpen} />);

        fireEvent.click(screen.getByRole("button", { name: /^Needs a pick/ }));
        fireEvent.click(screen.getByRole("button", { name: "Pick the Man of the Match of Match 5 · Royal Blue v Royal Gold" }));
        expect(onOpen).toHaveBeenCalledWith(35);
    });

    it("names a match by its number and its teams, or its teams alone", () => {
        expect(pendingTitle(pending(1, 3, 2))).toBe("Match 3 · Royal Blue v Royal Gold");
        expect(pendingTitle(pending(1, null, 2))).toBe("Royal Blue v Royal Gold");
    });
});
