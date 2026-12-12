import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { IBadge, IPlayerBadges } from "../../state/features/points/pointsTypes";
import TrophyCabinet from "./TrophyCabinet";

const mockBadges = jest.fn();
jest.mock("../../state/features/points/pointsSlice", () => ({
    useGetPlayerBadgesQuery: (...args: unknown[]) => mockBadges(...args),
}));

const badge = (type: string, label: string, count: number, overrides: Partial<IBadge> = {}): IBadge => ({
    type,
    tier: null,
    label,
    tierLabel: null,
    description: `How to earn ${label}`,
    count,
    lastEarnedOn: count ? "2026-12-11" : null,
    earnings: [],
    ...overrides,
});

const cabinet = (badges: IBadge[]): IPlayerBadges => ({
    playerId: 11,
    playerName: "Rafid Hasan",
    unlocked: badges.filter((b) => b.count > 0).length,
    total: badges.length,
    badges,
});

const BADGES = cabinet([
    badge("MAN_OF_THE_MATCH", "Man of the Match", 2, {
        earnings: [
            { earnedOn: "2026-12-11", period: null, matchId: 51, points: 11, shared: false, detail: "vs Red Lions · Weekly Session 12" },
            { earnedOn: "2026-12-04", period: null, matchId: 40, points: 9, shared: false, detail: "vs Blue Hawks · Weekly Session 11" },
        ],
    }),
    badge("PLAYER_OF_THE_DAY", "Player of the Day", 0),
    badge("PLAYER_OF_THE_WEEK", "Player of the Week", 1, {
        lastEarnedOn: "2026-12-06",
        earnings: [{ earnedOn: "2026-12-06", period: "2026-11-30", matchId: null, points: 25, shared: true, detail: "25 pts in 3 matches · shared" }],
    }),
    badge("PLAYER_OF_THE_MONTH", "Player of the Month", 0, { tier: 1, tierLabel: "1st place" }),
]);

const renderCabinet = (isOwn = false) =>
    render(
        <MemoryRouter>
            <TrophyCabinet playerId={11} isOwn={isOwn} />
        </MemoryRouter>,
    );

beforeEach(() => mockBadges.mockReset());

describe("TrophyCabinet", () => {
    it("asks for the player's badges", () => {
        mockBadges.mockReturnValue({ data: BADGES, isLoading: false, isError: false });
        renderCabinet();
        expect(mockBadges).toHaveBeenCalledWith({ playerId: 11 }, { skip: false });
    });

    it("sums up how much of the set is unlocked and the awards won", () => {
        mockBadges.mockReturnValue({ data: BADGES, isLoading: false, isError: false });
        renderCabinet();

        expect(screen.getByText("of 4").parentElement).toHaveTextContent("2of 4");
        expect(screen.getByText("Badges unlocked")).toBeInTheDocument();
        expect(screen.getByText("3 awards won")).toBeInTheDocument();
    });

    it("tags the badge earned most recently, only when there are several", () => {
        mockBadges.mockReturnValue({ data: BADGES, isLoading: false, isError: false });
        const { unmount } = renderCabinet();

        expect(screen.getByRole("button", { name: /Man of the Match: earned 2 times\. The latest award\./ })).toHaveTextContent("Latest");
        expect(screen.getByRole("button", { name: /Player of the Week/ })).not.toHaveTextContent("Latest");
        unmount();

        mockBadges.mockReturnValue({ data: cabinet([BADGES.badges[2]]), isLoading: false, isError: false });
        renderCabinet();
        expect(screen.getByRole("button", { name: /Player of the Week/ })).not.toHaveTextContent("Latest");
    });

    it("lights the earned badges first, with how often and when, then the rest in grey saying what they take", () => {
        mockBadges.mockReturnValue({ data: BADGES, isLoading: false, isError: false });
        renderCabinet();

        const earned = screen.getAllByRole("button");
        expect(earned).toHaveLength(2);
        expect(earned[0]).toHaveTextContent("Man of the Match");
        expect(earned[0]).toHaveTextContent("2 times · last Fri 11 Dec 2026");
        expect(earned[1]).toHaveTextContent("Player of the Week");
        expect(earned[1]).toHaveTextContent("Once · last Sun 6 Dec 2026");

        const tiles = screen.getAllByRole("listitem");
        expect(tiles).toHaveLength(4);
        expect(tiles[2]).toHaveTextContent("Player of the DayNot earned yet.How to earn Player of the Day");
        expect(tiles[3]).toHaveTextContent("Player of the Month1st placeNot earned yet.How to earn Player of the Month");
    });

    it("opens a badge's history, linking each Man of the Match to its match", async () => {
        mockBadges.mockReturnValue({ data: BADGES, isLoading: false, isError: false });
        renderCabinet();

        fireEvent.click(screen.getByRole("button", { name: /Man of the Match: earned 2 times/ }));

        const link = await screen.findByRole("link", { name: "vs Red Lions · Weekly Session 12" });
        expect(link).toHaveAttribute("href", "/fixtures/51");
        expect(screen.getByText("Fri 4 Dec 2026")).toBeInTheDocument();
    });

    it("says when a week was shared, by its dates", async () => {
        mockBadges.mockReturnValue({ data: BADGES, isLoading: false, isError: false });
        renderCabinet();

        fireEvent.click(screen.getByRole("button", { name: /Player of the Week: earned once/ }));

        expect(await screen.findByText("30 Nov – 6 Dec 2026")).toBeInTheDocument();
        expect(screen.getByText("25 pts in 3 matches · shared")).toBeInTheDocument();
    });

    it("encourages you on your own empty cabinet, and only states it on someone else's", () => {
        const empty = cabinet([badge("MAN_OF_THE_MATCH", "Man of the Match", 0)]);
        mockBadges.mockReturnValue({ data: empty, isLoading: false, isError: false });

        const { unmount } = renderCabinet(true);
        expect(screen.getByText(/earn your first/)).toBeInTheDocument();
        unmount();

        renderCabinet(false);
        expect(screen.getByText("No badges yet.")).toBeInTheDocument();
    });

    it("says so when the badges cannot be loaded", () => {
        mockBadges.mockReturnValue({ data: undefined, isLoading: false, isError: true });
        renderCabinet();
        expect(screen.getByText("Couldn't load the badges.")).toBeInTheDocument();
    });
});
