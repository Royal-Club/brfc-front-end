import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import WeeklySetupCard from "./WeeklySetupCard";

const mockSetUp = jest.fn();

jest.mock("../../../../state/features/manualFixtures/manualFixturesSlice", () => ({
  useSetUpWeeklySessionMutation: () => [mockSetUp, { isLoading: false }],
}));

jest.mock("../../../../state/features/tournaments/tournamentsSlice", () => ({
  useGetTournamentSummaryQuery: () => ({
    data: { content: [{ name: "Weekly", tournamentDate: "2026-12-15T12:30:00", venueName: "GreenVill" }] },
  }),
}));

const TEAMS = [
  { teamId: 1, teamName: "Team A" },
  { teamId: 2, teamName: "Team B" },
  { teamId: 3, teamName: "Team C" },
];

const summary = () =>
  within(screen.getByRole("list", { name: "Schedule summary" }))
    .getAllByRole("listitem")
    .map((chip) => chip.textContent);

beforeEach(() => {
  mockSetUp.mockReset();
  mockSetUp.mockReturnValue({ unwrap: () => Promise.resolve({ content: { matchCount: 6 } }) });
});

describe("WeeklySetupCard", () => {
  it("plans six matches for three teams from the tournament's kick-off", () => {
    render(<WeeklySetupCard tournamentId={92} teams={TEAMS} onDone={jest.fn()} onClose={jest.fn()} />);

    TEAMS.forEach((t) => expect(screen.getByRole("checkbox", { name: t.teamName })).toBeChecked());
    expect(summary().slice(0, 2)).toEqual(["6 matches", "4 per team"]);
    expect(screen.getByLabelText("Match 1: Team A vs Team B. Drag to change its slot.")).toBeInTheDocument();
    expect(screen.getByLabelText("Match 6: Team C vs Team A. Drag to change its slot.")).toBeInTheDocument();
    expect(screen.getByText("GreenVill")).toBeInTheDocument();
  });

  it("with two teams, every match is the same pairing and nothing moves", () => {
    render(<WeeklySetupCard tournamentId={92} teams={TEAMS} onDone={jest.fn()} onClose={jest.fn()} />);

    fireEvent.click(screen.getByRole("checkbox", { name: "Team C" }));

    expect(screen.getByRole("checkbox", { name: "Team C" })).not.toBeChecked();
    expect(summary()[0]).toBe("6 matches");
    expect(screen.queryByText(/per team/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Match 1: Team A vs Team B.")).toBeInTheDocument();
    expect(screen.queryByText(/Drag a match up or down/)).not.toBeInTheDocument();
  });

  it("creates the matches it shows", async () => {
    const onDone = jest.fn();
    render(<WeeklySetupCard tournamentId={92} teams={TEAMS} onDone={onDone} onClose={jest.fn()} />);

    fireEvent.click(screen.getByRole("button", { name: /Create 6 matches/ }));

    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(mockSetUp).toHaveBeenCalledWith({
      tournamentId: 92,
      teamIds: [1, 2, 3],
      startDate: "2026-12-15T12:30:00",
      sessionDurationMinutes: 90,
      matchDurationMinutes: 13,
      matchGapMinutes: 2,
      matchCount: 6,
      replace: false,
      matches: undefined,
    });
  });

  it("offers the way to build rounds by hand", () => {
    const onClose = jest.fn();
    render(<WeeklySetupCard tournamentId={92} teams={TEAMS} onDone={jest.fn()} onClose={onClose} />);

    fireEvent.click(screen.getByRole("button", { name: /Build rounds manually instead/ }));

    expect(onClose).toHaveBeenCalled();
  });

  it("replaces an existing setup once confirmed", async () => {
    render(
      <WeeklySetupCard
        tournamentId={92}
        teams={TEAMS}
        existing={{ matchCount: 6, teamIds: [1, 2], startDate: "2026-12-15T12:30:00", endDate: "2026-12-15T14:00:00" }}
        onDone={jest.fn()}
        onClose={jest.fn()}
      />
    );

    expect(screen.getByRole("heading", { name: "Change matches" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Replace with 6 matches/ }));
    expect(mockSetUp).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Replace" }));

    await waitFor(() => expect(mockSetUp).toHaveBeenCalled());
    expect(mockSetUp.mock.calls[0][0]).toMatchObject({ teamIds: [1, 2], replace: true, matchCount: 6 });
  });
});
