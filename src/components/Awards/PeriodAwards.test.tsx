import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { AwardPeriod, IPeriodAward, IRankingRow } from "../../state/features/points/pointsTypes";
import PeriodAwards from "./PeriodAwards";

const mockAwards = jest.fn();
jest.mock("../../state/features/points/pointsSlice", () => ({
    useGetPeriodAwardsQuery: (...args: unknown[]) => mockAwards(...args),
}));

const row = (playerId: number, playerName: string, points: number, rank: number): IRankingRow => ({
    position: rank,
    rank,
    tied: false,
    adminOrder: null,
    playerId,
    playerName,
    playingPosition: "STRIKER",
    points,
    individualPoints: points,
    matches: 2,
    wins: 1,
    draws: 0,
    losses: 1,
    cleanSheets: 0,
    goals: 3,
    assists: 1,
    hatTricks: 0,
    penaltySaves: 0,
    motmAwards: 1,
    yellowCards: 0,
    redCards: 0,
    ownGoals: 0,
});

const award = (period: AwardPeriod, firstDay: string, lastDay: string, winners: IRankingRow[], extra: Partial<IPeriodAward> = {}): IPeriodAward => ({
    period,
    firstDay,
    lastDay,
    timeZone: "Asia/Dhaka",
    decided: true,
    live: false,
    matchesCounted: 6,
    winners,
    leaders: winners,
    ...extra,
});

const RAFID = row(11, "Rafid Hasan", 13, 1);
const AYAN = row(12, "Ayan Chowdhury", 9, 2);
const TANIN = row(13, "Tanin Ahmed", 7, 3);

const DAYS = [
    award("DAY", "2026-12-11", "2026-12-11", [RAFID], { leaders: [RAFID, AYAN, TANIN] }),
    award("DAY", "2026-12-04", "2026-12-04", [AYAN]),
];
const WEEKS = [
    award("WEEK", "2026-12-07", "2026-12-13", [{ ...RAFID, tied: true }, { ...AYAN, rank: 1, tied: true }], { decided: false }),
];

const serve = (byPeriod: Partial<Record<AwardPeriod, unknown>>) =>
    mockAwards.mockImplementation(({ period }: { period: AwardPeriod }) => byPeriod[period] ?? { data: [], isLoading: false, isError: false });

const card = (title: string) => screen.getByRole("region", { name: title });

beforeEach(() => mockAwards.mockReset());

describe("PeriodAwards", () => {
    it("asks for the latest days and weeks", () => {
        serve({});
        render(<PeriodAwards photos={{}} onPlayer={jest.fn()} />);
        expect(mockAwards).toHaveBeenCalledWith({ period: "DAY", limit: 6 });
        expect(mockAwards).toHaveBeenCalledWith({ period: "WEEK", limit: 6 });
    });

    it("crowns the latest day's winner, with the next two and the winners before", () => {
        serve({ DAY: { data: DAYS, isLoading: false, isError: false } });
        render(<PeriodAwards photos={{}} onPlayer={jest.fn()} />);

        const day = card("Player of the Day");
        expect(within(day).getByText("Decided")).toBeInTheDocument();
        expect(within(day).getByText("Fri 11 Dec 2026")).toBeInTheDocument();
        expect(within(day).getByRole("button", { name: "Rafid Hasan" })).toBeInTheDocument();
        expect(within(day).getByText("13 pts · 3 goals · 1 assist · 2 matches")).toBeInTheDocument();

        const chasers = within(day).getByRole("list", { name: "Next best" });
        expect(within(chasers).getAllByRole("listitem").map((li) => li.textContent)).toEqual([
            expect.stringContaining("Ayan Chowdhury"),
            expect.stringContaining("Tanin Ahmed"),
        ]);

        expect(within(day).getByText("Fri 4 Dec 2026")).toBeInTheDocument();
    });

    it("names every joint winner of a week still being played", () => {
        serve({ WEEK: { data: WEEKS, isLoading: false, isError: false } });
        render(<PeriodAwards photos={{}} onPlayer={jest.fn()} />);

        const week = card("Player of the Week");
        expect(within(week).getByText("In progress")).toBeInTheDocument();
        expect(within(week).getByText("7–13 Dec 2026")).toBeInTheDocument();
        expect(within(week).getByRole("button", { name: "Rafid Hasan" })).toBeInTheDocument();
        expect(within(week).getByRole("button", { name: "Ayan Chowdhury" })).toBeInTheDocument();
        expect(within(week).getByText("Shared")).toBeInTheDocument();
        expect(within(week).getByText(/decided when the week ends/)).toBeInTheDocument();
    });

    it("shows a match day being played as live", () => {
        serve({ DAY: { data: [award("DAY", "2026-12-11", "2026-12-11", [RAFID], { decided: false, live: true })], isLoading: false, isError: false } });
        render(<PeriodAwards photos={{}} onPlayer={jest.fn()} />);
        expect(within(card("Player of the Day")).getByText("Live")).toBeInTheDocument();
    });

    it("opens a winner's points at the month of the award", () => {
        serve({ DAY: { data: DAYS, isLoading: false, isError: false } });
        const onPlayer = jest.fn();
        render(<PeriodAwards photos={{}} onPlayer={onPlayer} />);

        fireEvent.click(within(card("Player of the Day")).getByRole("button", { name: "Rafid Hasan" }));
        expect(onPlayer).toHaveBeenCalledWith(11, "2026-12");
    });

    it("waits for the first completed match day", () => {
        serve({});
        render(<PeriodAwards photos={{}} onPlayer={jest.fn()} />);
        expect(within(card("Player of the Day")).getByText("No completed match day yet.")).toBeInTheDocument();
        expect(within(card("Player of the Week")).getByText("No completed week yet.")).toBeInTheDocument();
    });
});
