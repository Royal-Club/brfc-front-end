import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { AwardPeriod, IMatchDayMotm, IRecentMotm } from "../../state/features/points/pointsTypes";
import { loaded, periodAward, rankingRow } from "../Rankings/testFixtures";
import AwardSpotlights, { RECENT_DAYS, matchLabel, resultLine, scoreLine } from "./AwardSpotlights";

const mockPeriods = jest.fn();
const mockMotm = jest.fn();
jest.mock("../../state/features/points/pointsSlice", () => ({
    useGetPeriodAwardsQuery: (...args: unknown[]) => mockPeriods(...args),
    useGetLatestDayMotmQuery: (...args: unknown[]) => mockMotm(...args),
}));

const RAFID = rankingRow(11, "Rafid Hasan", { points: 13, goals: 3, assists: 1, matches: 2 });
const AYAN = rankingRow(12, "Ayan Chowdhury", { points: 13, goals: 3, assists: 1, matches: 3 });

const MOTM: IRecentMotm = {
    matchId: 7,
    // 19:00 UTC on 30 Nov is 01:00 on 1 Dec in Dhaka: the award belongs to December.
    matchDate: "2026-11-30T19:00:00",
    matchOrder: 3,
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

/** A Monday session, 30 Nov, of three matches: Rafid the Man of the first and the last. */
const DAY: IMatchDayMotm = {
    day: "2026-11-30",
    timeZone: "Asia/Dhaka",
    decided: true,
    live: false,
    matchesCounted: 3,
    menOfTheMatch: [
        { ...MOTM, matchId: 5, matchOrder: 1, matchDate: "2026-11-30T13:00:00", teamScore: 3, opponentScore: 1 },
        {
            ...MOTM,
            matchId: 6,
            matchOrder: 2,
            matchDate: "2026-11-30T14:00:00",
            playerId: 12,
            playerName: "Ayan Chowdhury",
            teamName: "Royal Gold",
            opponentName: "Royal Blue",
            teamScore: 1,
            opponentScore: 1,
        },
        MOTM,
    ],
};

const serve = (periods: Partial<Record<AwardPeriod, unknown>>, motm: unknown = loaded(null)) => {
    mockPeriods.mockImplementation(({ period }: { period: AwardPeriod }) => periods[period] ?? loaded([]));
    mockMotm.mockReturnValue(motm);
};

const card = (title: string) => screen.getByRole("region", { name: title });

beforeEach(() => {
    mockPeriods.mockReset();
    mockMotm.mockReset();
});

describe("AwardSpotlights", () => {
    it("asks for the latest day (shared with the history), week and match day's Men of the Match", () => {
        serve({});
        render(<AwardSpotlights photos={{}} onPlayer={jest.fn()} />);
        expect(mockPeriods).toHaveBeenCalledWith({ period: "DAY", limit: RECENT_DAYS });
        expect(mockPeriods).toHaveBeenCalledWith({ period: "WEEK", limit: 1 });
        expect(mockMotm).toHaveBeenCalled();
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

    it("shows the Man of the Match of every match of the latest day, in the order they were played", () => {
        serve({}, loaded(DAY));
        render(<AwardSpotlights photos={{}} onPlayer={jest.fn()} />);

        const motm = card("Men of the Match");
        // The match day, and how many matches it had: one Man of the Match each.
        expect(motm).toHaveTextContent("Mon, 30 Nov 2026 · 3 matches");
        const picks = within(within(motm).getByRole("list", { name: "Each match's Man of the Match" })).getAllByRole("button");
        expect(picks.map((b) => b.getAttribute("aria-label"))).toEqual([
            "Rafid Hasan, Man of Match 1: Royal Blue 3–1 Royal Gold",
            "Ayan Chowdhury, Man of Match 2: Royal Gold 1–1 Royal Blue",
            "Rafid Hasan, Man of Match 3: Royal Blue 4–2 Royal Gold",
        ]);
        // Each face (initials without a photo) tagged with its match, then the result from the winner's side.
        expect(picks.map((b) => b.textContent)).toEqual([
            "RHM1Rafid HasanWon 3–1",
            "ACM2Ayan ChowdhuryDrew 1–1",
            "RHM3Rafid HasanWon 4–2",
        ]);
        // The teams, the numbers and the tournament on hover.
        expect(picks[2]).toHaveAttribute("title", "Match 3 · Royal Blue 4–2 Royal Gold · 2 goals, 1 assist · Weekly session");
        expect(within(motm).queryByText(/in progress|live/i)).toBeNull();
    });

    it("opens a Man of the Match at the club month of their match", () => {
        serve({}, loaded(DAY));
        const onPlayer = jest.fn();
        render(<AwardSpotlights photos={{}} onPlayer={onPlayer} />);

        const [first, , last] = within(card("Men of the Match")).getAllByRole("button");
        fireEvent.click(first);
        expect(onPlayer).toHaveBeenLastCalledWith(11, "2026-11");
        // Past midnight in Dhaka the match is December's, though its match day is still 30 Nov.
        fireEvent.click(last);
        expect(onPlayer).toHaveBeenLastCalledWith(11, "2026-12");
    });

    it("says how many of the day's matches still wait for a Man of the Match to be picked", () => {
        serve({}, loaded({ ...DAY, matchesCounted: 4 }));
        render(<AwardSpotlights photos={{}} onPlayer={jest.fn()} />);
        expect(card("Men of the Match")).toHaveTextContent("Mon, 30 Nov 2026 · 4 matches · 1 awaiting a pick");
    });

    it("shows a match day still being played as in progress, or live while a match is on", () => {
        serve({}, loaded({ ...DAY, decided: false }));
        const { unmount } = render(<AwardSpotlights photos={{}} onPlayer={jest.fn()} />);
        expect(within(card("Men of the Match")).getByText("In progress")).toHaveAttribute("title", "More of the day's matches to play");
        unmount();

        serve({}, loaded({ ...DAY, decided: false, live: true }));
        render(<AwardSpotlights photos={{}} onPlayer={jest.fn()} />);
        expect(within(card("Men of the Match")).getByText("Live")).toBeInTheDocument();
    });

    it("leaves the match's number off a match without one", () => {
        serve({}, loaded({ ...DAY, matchesCounted: 1, menOfTheMatch: [{ ...MOTM, matchOrder: null }] }));
        render(<AwardSpotlights photos={{}} onPlayer={jest.fn()} />);

        const pick = within(card("Men of the Match")).getByRole("button");
        expect(pick).toHaveAccessibleName("Rafid Hasan, Man of the Match: Royal Blue 4–2 Royal Gold");
        expect(pick).toHaveTextContent(/^RHRafid HasanWon 4–2$/);
        expect(card("Men of the Match")).toHaveTextContent("1 match");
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
        expect(within(card("Men of the Match")).getByText("No Man of the Match decided yet.")).toBeInTheDocument();
    });

    it("waits while every match of the day still waits for its pick", () => {
        serve({}, loaded({ ...DAY, matchesCounted: 2, menOfTheMatch: [] }));
        render(<AwardSpotlights photos={{}} onPlayer={jest.fn()} />);
        expect(within(card("Men of the Match")).getByText("No Man of the Match decided yet.")).toBeInTheDocument();
    });

    it("names a match by its number", () => {
        expect(matchLabel({ matchOrder: 6 })).toBe("Match 6");
        expect(matchLabel({ matchOrder: null })).toBeNull();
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
