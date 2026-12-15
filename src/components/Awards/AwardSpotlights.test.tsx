import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { AwardPeriod, IMatchDayMatch, IMatchDayMotm, IRecentMotm } from "../../state/features/points/pointsTypes";
import { loaded, periodAward, rankingRow } from "../Rankings/testFixtures";
import AwardSpotlights, { RECENT_DAYS, dayScore, matchLabel, resultLine, scoreLine } from "./AwardSpotlights";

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

const AYAN_MOTM: IRecentMotm = {
    ...MOTM,
    playerId: 12,
    playerName: "Ayan Chowdhury",
    teamName: "Royal Gold",
    opponentName: "Royal Blue",
};

/** A match of the day from the home side, Royal Blue. */
const dayMatch = (matchId: number, matchOrder: number | null, extra: Partial<IMatchDayMatch>): IMatchDayMatch => ({
    matchId,
    matchDate: "2026-11-30T13:00:00",
    matchOrder,
    tournamentId: 2,
    tournamentName: "Weekly session",
    homeTeamName: "Royal Blue",
    awayTeamName: "Royal Gold",
    homeScore: 0,
    awayScore: 0,
    homePenalties: null,
    awayPenalties: null,
    status: "AUTO",
    winners: [],
    ...extra,
});

/**
 * A Monday session, 30 Nov, of four matches: Rafid wins the first and the last, Rafid and Ayan
 * share the second, and the third still waits for a pick.
 */
const DAY: IMatchDayMotm = {
    day: "2026-11-30",
    timeZone: "Asia/Dhaka",
    decided: true,
    live: false,
    matches: [
        dayMatch(5, 1, {
            homeScore: 3,
            awayScore: 1,
            winners: [{ ...MOTM, matchId: 5, matchOrder: 1, matchDate: "2026-11-30T13:00:00", teamScore: 3, opponentScore: 1 }],
        }),
        dayMatch(6, 2, {
            homeScore: 1,
            awayScore: 1,
            status: "ADMIN_SHARED",
            winners: [
                { ...MOTM, matchId: 6, teamScore: 1, opponentScore: 1 },
                { ...AYAN_MOTM, matchId: 6, teamScore: 1, opponentScore: 1 },
            ],
        }),
        dayMatch(7, 3, { status: "TIE_PENDING" }),
        dayMatch(8, 4, { matchDate: MOTM.matchDate, homeScore: 4, awayScore: 2, winners: [{ ...MOTM, matchId: 8, matchOrder: 4 }] }),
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
        render(<AwardSpotlights photos={{}} onPlayer={jest.fn()} onMatch={jest.fn()} onRanking={jest.fn()} />);
        expect(mockPeriods).toHaveBeenCalledWith({ period: "DAY", limit: RECENT_DAYS });
        expect(mockPeriods).toHaveBeenCalledWith({ period: "WEEK", limit: 1 });
        expect(mockMotm).toHaveBeenCalled();
    });

    it("shows the latest Player of the Day with the points and numbers that won it", () => {
        serve({ DAY: loaded([periodAward("DAY", "2026-12-11", "2026-12-11", [RAFID])]) });
        render(<AwardSpotlights photos={{}} onPlayer={jest.fn()} onMatch={jest.fn()} onRanking={jest.fn()} />);

        const day = card("Player of the Day");
        expect(within(day).getByText("Fri, 11 Dec 2026")).toBeInTheDocument();
        expect(within(day).getByRole("button", { name: "Rafid Hasan" })).toBeInTheDocument();
        // The points beside the name, then what earned them.
        expect(day).toHaveTextContent("Rafid Hasan13 pts");
        expect(day).toHaveTextContent("3 Goals");
        expect(day).toHaveTextContent("1 Assist");
        expect(day).toHaveTextContent("2 Matches");
        // A decided day carries no state.
        expect(within(day).queryByText(/in progress|live/i)).toBeNull();
    });

    it("names every joint winner of a week still running", () => {
        serve({ WEEK: loaded([periodAward("WEEK", "2026-12-07", "2026-12-13", [RAFID, AYAN], { decided: false })]) });
        render(<AwardSpotlights photos={{}} onPlayer={jest.fn()} onMatch={jest.fn()} onRanking={jest.fn()} />);

        const week = card("Player of the Week");
        expect(within(week).getByText("7–13 Dec 2026")).toBeInTheDocument();
        // Joint winners are level on points: one figure for them all.
        expect(week).toHaveTextContent("Ayan Chowdhury13 ptsShared");
        expect(week).toHaveTextContent("3 Goals");
        expect(within(week).getByRole("button", { name: "Rafid Hasan" })).toBeInTheDocument();
        expect(within(week).getByRole("button", { name: "Ayan Chowdhury" })).toBeInTheDocument();
        expect(within(week).getByText("Shared")).toBeInTheDocument();
        expect(within(week).getByText("In progress")).toHaveAttribute("title", "Decided when the week ends");
    });

    it("opens the day's and the week's whole ranking, the day able to step through the recent days", () => {
        serve({
            DAY: loaded([
                periodAward("DAY", "2026-12-11", "2026-12-11", [RAFID]),
                periodAward("DAY", "2026-12-04", "2026-12-04", [AYAN]),
            ]),
            WEEK: loaded([periodAward("WEEK", "2026-12-07", "2026-12-13", [RAFID])]),
        });
        const onRanking = jest.fn();
        render(<AwardSpotlights photos={{}} onPlayer={jest.fn()} onMatch={jest.fn()} onRanking={onRanking} />);

        fireEvent.click(within(card("Player of the Day")).getByRole("button", { name: "Day Ranking" }));
        expect(onRanking).toHaveBeenLastCalledWith({ period: "DAY", day: "2026-12-11", days: ["2026-12-11", "2026-12-04"] });
        fireEvent.click(within(card("Player of the Week")).getByRole("button", { name: "Week Ranking" }));
        expect(onRanking).toHaveBeenLastCalledWith({ period: "WEEK", day: "2026-12-07", days: ["2026-12-07"] });
    });

    it("offers no ranking before there is anything to rank", () => {
        serve({});
        render(<AwardSpotlights photos={{}} onPlayer={jest.fn()} onMatch={jest.fn()} onRanking={jest.fn()} />);
        expect(screen.queryByRole("button", { name: /ranking/i })).toBeNull();
    });

    it("shows a match day being played as live", () => {
        serve({ DAY: loaded([periodAward("DAY", "2026-12-11", "2026-12-11", [RAFID], { decided: false, live: true })]) });
        render(<AwardSpotlights photos={{}} onPlayer={jest.fn()} onMatch={jest.fn()} onRanking={jest.fn()} />);
        expect(within(card("Player of the Day")).getByText("Live")).toBeInTheDocument();
    });

    it("shows every match of the latest day in the order played, wherever its Man of the Match stands", () => {
        serve({}, loaded(DAY));
        render(<AwardSpotlights photos={{}} onPlayer={jest.fn()} onMatch={jest.fn()} onRanking={jest.fn()} />);

        const motm = card("Men of the Match");
        // The match day, how many matches it had, and how many still wait for a pick.
        expect(motm).toHaveTextContent("Mon, 30 Nov 2026 · 4 matches · 1 to be decided");
        const tiles = within(within(motm).getByRole("list", { name: "Each match's Man of the Match" })).getAllByRole("button");
        expect(tiles.map((b) => b.getAttribute("aria-label"))).toEqual([
            "Rafid Hasan, Man of Match 1: Royal Blue 3–1 Royal Gold",
            "Rafid Hasan & Ayan Chowdhury share Man of Match 2: Royal Blue 1–1 Royal Gold",
            "Man of Match 3 not decided yet, players level: Royal Blue 0–0 Royal Gold",
            "Rafid Hasan, Man of Match 4: Royal Blue 4–2 Royal Gold",
        ]);
        // Decided: the face (initials without a photo) tagged with the match, then the result from the winner's side.
        expect(tiles[0]).toHaveTextContent(/^RHM1Rafid HasanWon 3–1$/);
        // Shared: both faces, both names and the score.
        expect(tiles[1]).toHaveTextContent(/^RHACM2Rafid Hasan & Ayan ChowdhuryShared · 1–1$/);
        // Waiting: a question in place of a face.
        expect(tiles[2]).toHaveTextContent(/^\?M3Decision needed0–0$/);
        // The teams, the numbers and the tournament on hover.
        expect(tiles[3]).toHaveAttribute("title", "Match 4 · Royal Blue 4–2 Royal Gold · 2 goals, 1 assist · Weekly session");
        expect(tiles[2]).toHaveAttribute("title", "Match 3 · Royal Blue 0–0 Royal Gold · Decision needed · Weekly session");
        expect(tiles[1]).toHaveAttribute("title", "Match 2 · Royal Blue 1–1 Royal Gold · Shared by Rafid Hasan & Ayan Chowdhury · Weekly session");
        expect(within(motm).queryByText(/in progress|live/i)).toBeNull();
    });

    it("opens a Man of the Match at the club month of their match, and a shared or waiting match at its page", () => {
        serve({}, loaded(DAY));
        const onPlayer = jest.fn();
        const onMatch = jest.fn();
        render(<AwardSpotlights photos={{}} onPlayer={onPlayer} onMatch={onMatch} onRanking={jest.fn()} />);

        const [first, shared, waiting, last] = within(card("Men of the Match")).getAllByRole("button");
        fireEvent.click(first);
        expect(onPlayer).toHaveBeenLastCalledWith(11, "2026-11");
        // Past midnight in Dhaka the match is December's, though its match day is still 30 Nov.
        fireEvent.click(last);
        expect(onPlayer).toHaveBeenLastCalledWith(11, "2026-12");
        // The match page shows a shared award in full, and is where the pick is made.
        fireEvent.click(shared);
        expect(onMatch).toHaveBeenLastCalledWith(6);
        fireEvent.click(waiting);
        expect(onMatch).toHaveBeenLastCalledWith(7);
        expect(onPlayer).toHaveBeenCalledTimes(2);
    });

    it("shows a match nobody played in as having no Man of the Match", () => {
        serve({}, loaded({ ...DAY, matches: [dayMatch(9, 1, { status: "NO_CANDIDATES" })] }));
        render(<AwardSpotlights photos={{}} onPlayer={jest.fn()} onMatch={jest.fn()} onRanking={jest.fn()} />);

        const tile = within(card("Men of the Match")).getByRole("button");
        expect(tile).toHaveAccessibleName("No Man of Match 1, nobody on the team sheets: Royal Blue 0–0 Royal Gold");
        expect(tile).toHaveTextContent("No players");
        expect(card("Men of the Match")).toHaveTextContent("1 match");
        expect(card("Men of the Match")).not.toHaveTextContent("to be decided");
    });

    it("shows a match day still being played as in progress, or live while a match is on", () => {
        serve({}, loaded({ ...DAY, decided: false }));
        const { unmount } = render(<AwardSpotlights photos={{}} onPlayer={jest.fn()} onMatch={jest.fn()} onRanking={jest.fn()} />);
        expect(within(card("Men of the Match")).getByText("In progress")).toHaveAttribute("title", "More of the day's matches to play");
        unmount();

        serve({}, loaded({ ...DAY, decided: false, live: true }));
        render(<AwardSpotlights photos={{}} onPlayer={jest.fn()} onMatch={jest.fn()} onRanking={jest.fn()} />);
        expect(within(card("Men of the Match")).getByText("Live")).toBeInTheDocument();
    });

    it("leaves the match's number off a match without one", () => {
        serve({}, loaded({ ...DAY, matches: [dayMatch(8, null, { homeScore: 4, awayScore: 2, winners: [{ ...MOTM, matchOrder: null }] })] }));
        render(<AwardSpotlights photos={{}} onPlayer={jest.fn()} onMatch={jest.fn()} onRanking={jest.fn()} />);

        const pick = within(card("Men of the Match")).getByRole("button");
        expect(pick).toHaveAccessibleName("Rafid Hasan, Man of the Match: Royal Blue 4–2 Royal Gold");
        expect(pick).toHaveTextContent(/^RHRafid HasanWon 4–2$/);
    });

    it("opens a period winner at the month of the award", () => {
        serve({ DAY: loaded([periodAward("DAY", "2026-11-30", "2026-11-30", [RAFID])]) });
        const onPlayer = jest.fn();
        render(<AwardSpotlights photos={{}} onPlayer={onPlayer} onMatch={jest.fn()} onRanking={jest.fn()} />);
        fireEvent.click(within(card("Player of the Day")).getByRole("button", { name: "Rafid Hasan" }));
        expect(onPlayer).toHaveBeenCalledWith(11, "2026-11");
    });

    it("waits for the first of each award", () => {
        serve({});
        render(<AwardSpotlights photos={{}} onPlayer={jest.fn()} onMatch={jest.fn()} onRanking={jest.fn()} />);
        expect(within(card("Player of the Day")).getByText("No completed match day yet.")).toBeInTheDocument();
        expect(within(card("Player of the Week")).getByText("No completed week yet.")).toBeInTheDocument();
        expect(within(card("Men of the Match")).getByText("No completed match day yet.")).toBeInTheDocument();
    });

    it("writes a match's score from the home side, the shootout after it", () => {
        expect(dayScore(dayMatch(1, 1, { homeScore: 2, awayScore: 1 }))).toBe("2–1");
        expect(dayScore(dayMatch(1, 1, { homeScore: 1, awayScore: 1, homePenalties: 4, awayPenalties: 3 }))).toBe("1–1 (4–3 p)");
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
