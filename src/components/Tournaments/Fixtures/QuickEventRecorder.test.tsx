import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { IFixture } from "../../../state/features/fixtures/fixtureTypes";
import QuickEventRecorder from "./QuickEventRecorder";

// The first antd modal render is slow when the whole suite runs at once.
jest.setTimeout(20000);

const mockRecord = jest.fn();
jest.mock("../../../state/features/fixtures/fixturesSlice", () => ({
  useRecordMatchEventMutation: () => [mockRecord, { isLoading: false }],
}));
jest.mock("../../../hooks/useMatchClock", () => () => "37:00");
jest.mock("../../../utils/matchTimeUtils", () => ({ calculateElapsedMinutes: () => 37 }));

const FIXTURE = {
  id: 9,
  homeTeamId: 1,
  homeTeamName: "Royal Blue",
  awayTeamId: 2,
  awayTeamName: "Royal Gold",
  matchStatus: "IN_PROGRESS",
} as IFixture;
const HOME = [
  { id: 11, name: "Ann Rahman" },
  { id: 12, name: "Ben Karim" },
];
const AWAY = [{ id: 21, name: "Cal Hossain" }];

const pick = (groupName: string, option: string) =>
  fireEvent.click(within(screen.getByRole("group", { name: groupName })).getByRole("button", { name: option }));
const proxyButton = () => screen.queryByRole("button", { name: /Proxy player$/ });

beforeEach(() => {
  mockRecord.mockReset();
  mockRecord.mockReturnValue({ unwrap: () => Promise.resolve({}) });
});

const renderRecorder = (onSuccess = jest.fn(), away = AWAY) =>
  render(
    <QuickEventRecorder matchId={9} fixture={FIXTURE} homeTeamPlayers={HOME} awayTeamPlayers={away} onSuccess={onSuccess} />
  );

describe("QuickEventRecorder", () => {
  it("records a goal with its assist at the match clock's minute", async () => {
    const onSuccess = jest.fn();
    renderRecorder(onSuccess);

    fireEvent.click(screen.getByRole("button", { name: /^Goal/ }));
    pick("Team", "Royal Blue");
    pick("Player", "Ann Rahman");
    pick("Assist", "Ben Karim");
    fireEvent.click(screen.getByRole("button", { name: "Record Event" }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(mockRecord).toHaveBeenCalledWith({
      matchId: 9,
      eventType: "GOAL",
      playerId: 11,
      teamId: 1,
      eventTime: 37,
      relatedPlayerId: 12,
    });
  });

  it("records a card at the minute typed in", async () => {
    renderRecorder();

    fireEvent.click(screen.getByRole("button", { name: /^Yellow card/ }));
    expect(screen.queryByRole("group", { name: "Event type" })).not.toBeInTheDocument();
    pick("Team", "Royal Gold");
    pick("Player", "Cal Hossain");
    expect(screen.queryByRole("group", { name: "Assist" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("spinbutton", { name: "Minute" }), { target: { value: "12" } });
    fireEvent.click(screen.getByRole("button", { name: "Record Event" }));

    await waitFor(() => expect(mockRecord).toHaveBeenCalled());
    expect(mockRecord.mock.calls[0][0]).toMatchObject({ eventType: "YELLOW_CARD", teamId: 2, playerId: 21, eventTime: 12 });
  });

  it("records a proxy's goal for the team, with a team-mate's assist and no scorer", async () => {
    const onSuccess = jest.fn();
    renderRecorder(onSuccess);

    fireEvent.click(screen.getByRole("button", { name: /^Goal/ }));
    pick("Team", "Royal Blue");
    expect(screen.getByRole("button", { name: /^Record Goal/ })).toBeDisabled();
    fireEvent.click(proxyButton()!);
    expect(screen.getByText(/No player is credited with it/)).toBeInTheDocument();
    pick("Assist", "Ann Rahman");
    fireEvent.click(screen.getByRole("button", { name: "Record Event" }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    const sent = mockRecord.mock.calls[0][0];
    expect(sent).toEqual({ matchId: 9, eventType: "GOAL", proxy: true, teamId: 1, eventTime: 37, relatedPlayerId: 11 });
    expect(sent).not.toHaveProperty("playerId");
  });

  it("offers a proxy for an own goal even when the team lists no players", async () => {
    renderRecorder(jest.fn(), []);

    fireEvent.click(screen.getByRole("button", { name: /^Own goal/ }));
    pick("Team", "Royal Gold");
    expect(screen.getByText("No players are listed for this team.")).toBeInTheDocument();
    fireEvent.click(proxyButton()!);
    expect(screen.getByText(/the other side's score/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Record Event" }));

    await waitFor(() => expect(mockRecord).toHaveBeenCalled());
    expect(mockRecord.mock.calls[0][0]).toMatchObject({ eventType: "OWN_GOAL", proxy: true, teamId: 2 });
    expect(mockRecord.mock.calls[0][0]).not.toHaveProperty("playerId");
  });

  it("offers no proxy for a card: it names its player", () => {
    renderRecorder();

    fireEvent.click(screen.getByRole("button", { name: /^Yellow card/ }));
    pick("Team", "Royal Blue");

    expect(proxyButton()).not.toBeInTheDocument();
  });
});
