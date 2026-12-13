import React from "react";
import { render, screen } from "@testing-library/react";
import NextMatchday from "./NextMatchday";

const mockLatest = jest.fn();
jest.mock("../../state/features/tournaments/tournamentsSlice", () => ({
    useGetLatestTournamentWithUserStatusQuery: () => mockLatest(),
}));
jest.mock("../Dashboard/LatestTournamentCard", () => () => <div>Matchday card</div>);

beforeEach(() => mockLatest.mockReset());

describe("NextMatchday", () => {
    it("leads the dashboard with the match that is on or coming up", () => {
        mockLatest.mockReturnValue({ data: { content: { tournament: { id: 4 } } }, isLoading: false });
        render(<NextMatchday />);
        expect(screen.getByRole("region", { name: "Next matchday" })).toHaveTextContent("Matchday card");
    });

    it("holds its place while the match loads, so the page does not jump", () => {
        mockLatest.mockReturnValue({ data: undefined, isLoading: true });
        render(<NextMatchday />);
        expect(screen.getByRole("region", { name: "Next matchday" })).toBeInTheDocument();
    });

    it("goes when no match is on or coming up", () => {
        mockLatest.mockReturnValue({ data: { content: null }, isLoading: false });
        const { container } = render(<NextMatchday />);
        expect(container).toBeEmptyDOMElement();
    });
});
