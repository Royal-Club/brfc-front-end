import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import JoinTournament from "./JoinTournament";

let mockChatOpen = false;

jest.mock("react-redux", () => ({
  useSelector: (select: (state: unknown) => unknown) =>
    select({ loginInfo: { roles: ["PLAYER"], userId: "1" } }),
}));

jest.mock("../../hooks/useJoinTournament", () => () => ({
  players: [
    {
      playerId: 1, playerName: "Rafid Hasan", employeeId: "11300", comments: "",
      participationStatus: true, tournamentParticipantId: 1,
    },
  ],
  isLoading: false,
  isUpdating: false,
  handleUpdate: () => undefined,
  nextTournament: { tournamentId: 92, tournamentName: "Weekly", tournamentDate: "2026-12-15T12:30:00" },
}));

jest.mock("../../state/features/teamChat/teamChatSlice", () => ({
  useGetMyTeamChatRoomQuery: () => ({ data: mockChatOpen ? { open: true } : null }),
}));

jest.mock("../../state/features/tournaments/tournamentsSlice", () => ({
  useGetTournamentSummaryQuery: () => ({ data: { content: [{ venueName: "GreenVill" }] } }),
  useGetGoalKeeperPriorityQueueQuery: () => ({
    data: undefined, isLoading: false, isFetching: false, isError: false, refetch: () => undefined,
  }),
}));

// Pulls in the store through its authorized fetch; nobody here has a photo.
jest.mock("../../utils/playerPhotoUtils", () => ({ toAbsolutePlayerPhotoUrl: () => undefined }));

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/tournaments/join-tournament/92"]}>
      <Routes>
        <Route path="/tournaments/join-tournament/:id" element={<JoinTournament />} />
        <Route path="/tournaments" element={<p>All tournaments page</p>} />
        <Route path="/tournaments/team-building/:id" element={<p>Team building page</p>} />
        <Route path="/tournaments/team-chat/:id" element={<p>Team chat page</p>} />
      </Routes>
    </MemoryRouter>,
  );

const bar = () => within(screen.getByRole("navigation"));

beforeEach(() => {
  mockChatOpen = false;
});

describe("JoinTournament matchday bar", () => {
  it("leads to team building", () => {
    renderPage();
    fireEvent.click(bar().getByRole("button", { name: /teams & fixtures/i }));
    expect(screen.getByText("Team building page")).toBeInTheDocument();
  });

  it("leads back to all tournaments", () => {
    renderPage();
    fireEvent.click(bar().getByRole("button", { name: /all tournaments/i }));
    expect(screen.getByText("All tournaments page")).toBeInTheDocument();
  });

  it("opens the goalkeeper queue", async () => {
    renderPage();
    fireEvent.click(bar().getByRole("button", { name: /gk priority/i }));
    expect(await screen.findByText("Goalkeeper Priority Queue")).toBeInTheDocument();
  });

  it("offers team chat only while the room is open", () => {
    const { unmount } = renderPage();
    expect(bar().queryByRole("button", { name: /team chat/i })).not.toBeInTheDocument();
    unmount();

    mockChatOpen = true;
    renderPage();
    fireEvent.click(bar().getByRole("button", { name: /team chat/i }));
    expect(screen.getByText("Team chat page")).toBeInTheDocument();
  });
});
