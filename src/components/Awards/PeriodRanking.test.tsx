import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { IPeriodAward } from "../../state/features/points/pointsTypes";
import { periodAward, rankingRow } from "../Rankings/testFixtures";
import PeriodRanking from "./PeriodRanking";

const mockAward = jest.fn();
jest.mock("../../state/features/points/pointsSlice", () => ({
    useGetPeriodAwardQuery: (...args: unknown[]) => mockAward(...args),
}));

/** The 11 Dec session: Rafid wins it, Ayan and Tanin level behind him, Me last. */
const RAFID = rankingRow(11, "Rafid Hasan", { rank: 1, position: 1, points: 13, goals: 3, assists: 2, matches: 3, wins: 2, losses: 1 });
const AYAN = rankingRow(12, "Ayan Chowdhury", { rank: 2, position: 2, tied: true, points: 9, goals: 1, matches: 3, wins: 1, draws: 1, losses: 1 });
const TANIN = rankingRow(13, "Tanin Ahmed", { rank: 2, position: 3, tied: true, points: 9, goals: 1, matches: 3, wins: 1, draws: 1, losses: 1 });
const ME = rankingRow(14, "Me Myself", { rank: 4, position: 4, points: 4, matches: 2, wins: 1, losses: 1 });

const DEC_11 = periodAward("DAY", "2026-12-11", "2026-12-11", [RAFID], {
    matchesCounted: 4,
    rankings: [RAFID, AYAN, TANIN, ME],
});
const DAYS = ["2026-12-11", "2026-12-04", "2026-11-27"];

/** An RTK Query result for the args asked for. */
const served = (award: IPeriodAward | undefined, extra: object = {}) => ({
    data: award,
    currentData: award,
    isLoading: false,
    isFetching: false,
    isError: false,
    ...extra,
});

const open = (extra: Partial<React.ComponentProps<typeof PeriodRanking>> = {}) =>
    render(
        <PeriodRanking
            period="DAY"
            day="2026-12-11"
            days={DAYS}
            photos={{}}
            onPlayer={jest.fn()}
            onClose={jest.fn()}
            {...extra}
        />,
    );

const table = () => screen.getByRole("list", { name: "Points" });

beforeEach(() => {
    mockAward.mockReset();
    mockAward.mockReturnValue(served(DEC_11));
});

describe("PeriodRanking", () => {
    it("ranks everyone who played the day, the Player of the Day first, with the points each earned", () => {
        open();

        expect(mockAward).toHaveBeenCalledWith({ period: "DAY", day: "2026-12-11" });
        const dialog = screen.getByRole("dialog");
        expect(dialog).toHaveTextContent("Day Ranking");
        expect(dialog).toHaveTextContent("Fri, 11 Dec 2026");
        expect(dialog).toHaveTextContent("4 matches · 4 players");

        const rows = within(table()).getAllByRole("button");
        expect(rows.map((r) => r.getAttribute("aria-label"))).toEqual([
            "1. Rafid Hasan: 13 pts, Matches played 3, Wins, draws and losses 2-0-1, Goals 3, Assists 2, Man of the Match awards 0, Clean sheets 0, Yellow and red cards 0",
            "Joint 2. Ayan Chowdhury: 9 pts, Matches played 3, Wins, draws and losses 1-1-1, Goals 1, Assists 0, Man of the Match awards 0, Clean sheets 0, Yellow and red cards 0",
            "Joint 2. Tanin Ahmed: 9 pts, Matches played 3, Wins, draws and losses 1-1-1, Goals 1, Assists 0, Man of the Match awards 0, Clean sheets 0, Yellow and red cards 0",
            "4. Me Myself: 4 pts, Matches played 2, Wins, draws and losses 1-0-1, Goals 0, Assists 0, Man of the Match awards 0, Clean sheets 0, Yellow and red cards 0",
        ]);
    });

    it("shows each record as it reads aloud, the wins and the losses told apart", () => {
        open();

        const rafid = within(table()).getByRole("button", { name: /Rafid Hasan/ });
        const record = rafid.querySelector(".rk-record")!;
        expect(record).toHaveTextContent("2-0-1");
        expect(record.querySelector(".rk-record__w")).toHaveTextContent("2");
        expect(record.querySelector(".rk-record__0")).toHaveTextContent("0");
        expect(record.querySelector(".rk-record__l")).toHaveTextContent("1");
    });

    it("shows the signed-in player where they stand", () => {
        open({ meId: 14 });
        expect(screen.getByRole("dialog")).toHaveTextContent("You: 4 of 4 · 4 pts");
        expect(within(table()).getByRole("button", { name: /Me Myself/ })).toHaveClass("is-me");
    });

    it("marks a shared place where the signed-in player stands level", () => {
        open({ meId: 12 });
        expect(screen.getByRole("dialog")).toHaveTextContent("You: =2 of 4 · 9 pts");
    });

    it("steps to the days before and after, and not past the newest or the oldest", () => {
        open();
        const next = screen.getByRole("button", { name: "Next day" });
        const previous = screen.getByRole("button", { name: "Previous day" });
        expect(next).toBeDisabled();

        fireEvent.click(previous);
        expect(mockAward).toHaveBeenLastCalledWith({ period: "DAY", day: "2026-12-04" });
        expect(screen.getByRole("dialog")).toHaveTextContent("Fri, 4 Dec 2026");
        fireEvent.click(previous);
        expect(mockAward).toHaveBeenLastCalledWith({ period: "DAY", day: "2026-11-27" });
        expect(previous).toBeDisabled();

        fireEvent.click(screen.getByRole("button", { name: "Next day" }));
        expect(mockAward).toHaveBeenLastCalledWith({ period: "DAY", day: "2026-12-04" });
    });

    it("opens a player at the month of the day", () => {
        const onPlayer = jest.fn();
        open({ onPlayer });
        fireEvent.click(within(table()).getByRole("button", { name: /Ayan Chowdhury/ }));
        expect(onPlayer).toHaveBeenCalledWith(12, "2026-12");
    });

    it("shows a day still being played as live", () => {
        mockAward.mockReturnValue(served({ ...DEC_11, decided: false, live: true }));
        open();
        expect(within(screen.getByRole("dialog")).getByText("Live")).toBeInTheDocument();
    });

    it("waits for the day it steps to, rather than showing the one before under its date", () => {
        mockAward.mockReturnValue(served(undefined, { data: DEC_11, isFetching: true }));
        open();
        expect(screen.queryByRole("list", { name: "Points" })).toBeNull();
        expect(screen.getByRole("dialog").querySelector(".ant-spin")).not.toBeNull();
    });

    it("says when the day could not be loaded, or had no completed match", () => {
        mockAward.mockReturnValue(served(undefined, { isError: true }));
        const { unmount } = open();
        expect(screen.getByText("Couldn't load the day's ranking.")).toBeInTheDocument();
        unmount();

        mockAward.mockReturnValue(served({ ...DEC_11, winners: [], rankings: [], matchesCounted: 0 }));
        open();
        expect(screen.getByText("No completed match this day.")).toBeInTheDocument();
    });

    it("names a week by its seven days, even before it loads", () => {
        mockAward.mockReturnValue(served(undefined, { isFetching: true }));
        open({ period: "WEEK", day: "2026-12-07", days: ["2026-12-07"] });

        const dialog = screen.getByRole("dialog");
        expect(dialog).toHaveTextContent("Week Ranking");
        expect(dialog).toHaveTextContent("7–13 Dec 2026");
        expect(screen.getByRole("button", { name: "Previous week" })).toBeDisabled();
        expect(screen.getByRole("button", { name: "Next week" })).toBeDisabled();
    });
});
