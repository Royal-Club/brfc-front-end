import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MemoryRouter } from "react-router-dom";
import PlayerStatistics from "./PlayerStatistics";

const stat = (playerId: number, playerName: string, position: string, matches: number, goals: number, assists: number, yellow = 0) => ({
  playerId,
  playerName,
  position,
  statistics: {
    matchesPlayed: matches,
    goalsScored: goals,
    assists,
    goalsAndAssists: goals + assists,
    yellowCards: yellow,
    redCards: 0,
  },
});

const SQUAD = [
  stat(1, "Gol Striker", "Striker", 30, 19, 0),
  stat(2, "Mid Maker", "Central Midfield", 32, 11, 8, 2),
  stat(3, "Bo Back", "Right Back", 33, 4, 1),
];
let mockRows = SQUAD;
const mockStatsQuery = jest.fn();

jest.mock("react-redux", () => ({
  useSelector: (select: (state: unknown) => unknown) => select({ loginInfo: { roles: ["PLAYER"], userId: "2" } }),
}));

jest.mock("../../state/features/statistics/statisticsSlice", () => ({
  useGetPlayerStatisticsQuery: (args: unknown) => {
    mockStatsQuery(args);
    return { data: { content: mockRows }, isLoading: false, isFetching: false, isError: false, refetch: () => undefined };
  },
}));

jest.mock("../../state/features/tournaments/tournamentsSlice", () => ({
  useGetTournamentSessionsQuery: () => ({ data: { content: ["2026"] }, isLoading: false }),
  useGetTournamentsByYearQuery: () => ({ data: { content: [] }, isLoading: false }),
}));

jest.mock("../../state/features/player/playerSlice", () => ({
  useGetPlayersQuery: () => ({ data: { content: [] } }),
}));

// Pulls in the store through its authorized fetch; nobody here has a photo.
jest.mock("../../utils/playerPhotoUtils", () => ({ toAbsolutePlayerPhotoUrl: () => undefined }));

const renderPage = () =>
  render(
    <MemoryRouter>
      <PlayerStatistics />
    </MemoryRouter>,
  );

const leaders = () => within(screen.getByRole("group", { name: "Rank the leaderboard by" }));
// Each row's name links to the player's profile.
const order = (list: HTMLElement) => within(list).getAllByRole("link").map((link) => link.textContent);

const rowsOf = () => within(screen.getByRole("list", { name: /leaderboard/i })).getAllByRole("listitem");

beforeEach(() => {
  mockRows = SQUAD;
  mockStatsQuery.mockClear();
});

describe("PlayerStatistics", () => {
  it("asks for the whole squad at once, so the tiles can re-rank it without a round trip", () => {
    renderPage();
    expect(mockStatsQuery).toHaveBeenLastCalledWith({ tournamentId: undefined, position: undefined, limit: 500 });
  });

  it("ranks by goal involvements and names each stat's leader", () => {
    renderPage();
    expect(order(screen.getByRole("list", { name: "Leaderboard by goals + assists" }))).toEqual([
      "Gol Striker",
      "Mid Maker",
      "Bo Back",
    ]);
    expect(leaders().getByRole("button", { name: /top contributor/i })).toHaveAttribute("aria-pressed", "true");
    const boot = leaders().getByRole("button", { name: /golden boot/i });
    expect(boot).toHaveTextContent("19 Goals");
    expect(boot).toHaveTextContent("Gol Striker");
    expect(leaders().getByRole("button", { name: /playmaker/i })).toHaveTextContent("Mid Maker");
    const everPresent = leaders().getByRole("button", { name: /ever-present/i });
    expect(everPresent).toHaveTextContent("33 Matches");
    expect(everPresent).toHaveTextContent("Bo Back");
  });

  it("shares a rank between level players", () => {
    renderPage();
    const [first, second, third] = rowsOf();
    // Gol Striker and Mid Maker are level on 19 goal involvements.
    expect(first).toHaveTextContent(/^Rank 1\D/);
    expect(second).toHaveTextContent(/^Rank 1\D/);
    expect(third).toHaveTextContent(/^Rank 3\D/);
  });

  it("re-ranks the table from a leader tile", () => {
    renderPage();
    fireEvent.click(leaders().getByRole("button", { name: /ever-present/i }));
    expect(order(screen.getByRole("list", { name: "Leaderboard by matches" }))).toEqual([
      "Bo Back",
      "Mid Maker",
      "Gol Striker",
    ]);
    expect(screen.getByText("Ranked by matches")).toBeInTheDocument();
  });

  it("marks the signed-in player and shows their bookings", () => {
    renderPage();
    const marked = rowsOf().filter((r) => within(r).queryByText("You"));
    expect(marked).toHaveLength(1);
    expect(marked[0]).toHaveTextContent("Mid Maker");
    expect(within(marked[0]).getByTitle("Yellow cards")).toHaveTextContent("2 yellow cards");
  });

  it("pages through a long leaderboard", () => {
    mockRows = Array.from({ length: 25 }, (_, i) => stat(i + 1, `Player ${i + 1}`, "Striker", 10, 25 - i, 0));
    renderPage();
    expect(rowsOf()).toHaveLength(20);

    const pager = within(screen.getByRole("navigation", { name: "Leaderboard pages" }));
    fireEvent.click(pager.getByRole("button", { name: "Page 2" }));
    expect(rowsOf()).toHaveLength(5);
    expect(rowsOf()[0]).toHaveTextContent(/^Rank 21\D/);

    // A new page size starts again from the top.
    fireEvent.click(pager.getByRole("button", { name: "10" }));
    expect(rowsOf()).toHaveLength(10);
    expect(rowsOf()[0]).toHaveTextContent(/^Rank 1\D/);
  });

  it("says so when there is nothing to rank", () => {
    mockRows = [];
    renderPage();
    expect(screen.getByText("No player statistics yet.")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Rank the leaderboard by" })).not.toBeInTheDocument();
  });
});
