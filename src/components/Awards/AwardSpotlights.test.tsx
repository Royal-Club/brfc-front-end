import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { AwardPeriod, IRecentMotm } from "../../state/features/points/pointsTypes";
import { loaded, periodAward, rankingRow } from "../Rankings/testFixtures";
import AwardSpotlights, { RECENT_DAYS, resultLine, scoreLine } from "./AwardSpotlights";

const mockPeriods = jest.fn();
const mockMotm = jest.fn();
jest.mock("../../state/features/points/pointsSlice", () => ({
    useGetPeriodAwardsQuery: (...args: unknown[]) => mockPeriods(...args),
    useGetRecentMotmQuery: (...args: unknown[]) => mockMotm(...args),
}));

const RAFID = rankingRow(11, "Rafid Hasan", { points: 13, goals: 3, assists: 1, matches: 2 });
const AYAN = rankingRow(12, "Ayan Chowdhury", { points: 13, goals: 3, assists: 1, matches: 3 });

const MOTM: IRecentMotm = {
    matchId: 7,
    // 19:00 UTC on 30 Nov is 01:00 on 1 Dec in Dhaka: the award belongs to December.
    matchDate: "2026-11-30T19:00:00",
    tournamentId: 2,
    tournamentName: "Weekly session",
    teamName: "Royal Blue",
    opponentName: "Royal Gold",
    teamScore: 4,
    opponentScore: 2,
    teamPenalties: null,
    opponentPenalties: null,
    playerId: 11,
    playerName: "Rafid Hasan",
    playingPosition: "STRIKER",
    goals: 2,
    assists: 1,
    points: 11,
    motmPoints: 3,
};

const serve = (periods: Partial<Record<AwardPeriod, unknown>>, motm: unknown = loaded([])) => {
    mockPeriods.mockImplementation(({ period }: { period: AwardPeriod }) => periods[period] ?? loaded([]));
    mockMotm.mockReturnValue(motm);
};

const card = (title: string) => screen.getByRole("region", { name: title });

beforeEach(() => {
    mockPeriods.mockReset();
    mockMotm.mockReset();
});

describe("AwardSpotlights", () => {
    it("asks for the latest day (shared with the history), week and Man of the Match", () => {
        serve({});
        render(<AwardSpotlights photos={{}} onPlayer={jest.fn()} />);
        expect(mockPeriods).toHaveBeenCalledWith({ period: "DAY", limit: RECENT_DAYS });
        expect(mockPeriods).toHaveBeenCalledWith({ period: "WEEK", limit: 1 });
        expect(mockMotm).toHaveBeenCalledWith({ limit: 1 });
    });

    it("shows the latest Player of the Day with the numbers that won it", () => {
        serve({ DAY: loaded([periodAward("DAY", "2026-12-11", "2026-12-11", [RAFID])]) });
        render(<AwardSpotlights photos={{}} onPlayer={jest.fn()} />);

        const day = card("Player of the Day");
        expect(within(day).getByText("Fri, 11 Dec 2026")).toBeInTheDocument();
        expect(within(day).getByRole("button", { name: "Rafid Hasan" })).toBeInTheDocument();
        // A day is told by what was done in it, not its points.
        expect(day).not.toHaveTextContent("Pts");
        expect(day).toHaveTextContent("3 Goals");
        expect(day).toHaveTextContent("1 Assist");
        expect(day).toHaveTextContent("2 Matches");
        // A decided day carries no state.
        expect(within(day).queryByText(/in progress|live/i)).toBeNull();
    });

    it("names every joint winner of a week still running", () => {
        serve({ WEEK: loaded([periodAward("WEEK", "2026-12-07", "2026-12-13", [RAFID, AYAN], { decided: false })]) });
        render(<AwardSpotlights photos={{}} onPlayer={jest.fn()} />);

        const week = card("Player of the Week");
        expect(within(week).getByText("7–13 Dec 2026")).toBeInTheDocument();
        // A week by the points it added up to.
        expect(week).toHaveTextContent("13 Pts");
        expect(within(week).getByRole("button", { name: "Rafid Hasan" })).toBeInTheDocument();
        expect(within(week).getByRole("button", { name: "Ayan Chowdhury" })).toBeInTheDocument();
        expect(within(week).getByText("Shared")).toBeInTheDocument();
        expect(within(week).getByText("In progress")).toHaveAttribute("title", "Decided when the week ends");
    });

    it("shows a match day being played as live", () => {
        serve({ DAY: loaded([periodAward("DAY", "2026-12-11", "2026-12-11", [RAFID], { decided: false, live: true })]) });
        render(<AwardSpotlights photos={{}} onPlayer={jest.fn()} />);
        expect(within(card("Player of the Day")).getByText("Live")).toBeInTheDocument();
    });

    it("shows the latest Man of the Match with the score, and opens them at the club month of the match", () => {
        serve({}, loaded([MOTM]));
        const onPlayer = jest.fn();
        render(<AwardSpotlights photos={{}} onPlayer={onPlayer} />);

        const motm = card("Man of the Match");
        // Dated on the club clock, the way the day and week cards are.
        expect(motm).toHaveTextContent("Tue, 1 Dec 2026");
        expect(within(motm).getByText("Won 4–2")).toBeInTheDocument();
        // The teams are read out with the result, and named on hover.
        expect(within(motm).getByText("Royal Blue 4–2 Royal Gold:", { exact: false })).toHaveClass("rk-sr");
        expect(motm).toHaveTextContent("2 Goals");
        fireEvent.click(within(motm).getByRole("button", { name: "Rafid Hasan" }));
        expect(onPlayer).toHaveBeenCalledWith(11, "2026-12");
    });

    it("opens a period winner at the month of the award", () => {
        serve({ DAY: loaded([periodAward("DAY", "2026-11-30", "2026-11-30", [RAFID])]) });
        const onPlayer = jest.fn();
        render(<AwardSpotlights photos={{}} onPlayer={onPlayer} />);
        fireEvent.click(within(card("Player of the Day")).getByRole("button", { name: "Rafid Hasan" }));
        expect(onPlayer).toHaveBeenCalledWith(11, "2026-11");
    });

    it("waits for the first of each award", () => {
        serve({});
        render(<AwardSpotlights photos={{}} onPlayer={jest.fn()} />);
        expect(within(card("Player of the Day")).getByText("No completed match day yet.")).toBeInTheDocument();
        expect(within(card("Player of the Week")).getByText("No completed week yet.")).toBeInTheDocument();
        expect(within(card("Man of the Match")).getByText("No Man of the Match decided yet.")).toBeInTheDocument();
    });

    it("writes the score from the winner's side, penalties after it", () => {
        expect(scoreLine({ ...MOTM, teamScore: 1, opponentScore: 1, teamPenalties: 4, opponentPenalties: 3 })).toBe(
            "Royal Blue 1–1 (4–3 pens) Royal Gold",
        );
    });

    it("puts the result in a word, from the winner's side", () => {
        expect(resultLine(MOTM)).toBe("Won 4–2");
        expect(resultLine({ ...MOTM, teamScore: 1, opponentScore: 1, teamPenalties: 4, opponentPenalties: 3 })).toBe("Drew 1–1 (4–3 p)");
        expect(resultLine({ ...MOTM, teamScore: 0, opponentScore: 2 })).toBe("Lost 0–2");
    });
});
