import React from "react";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { IMatchEvent } from "../../../state/features/fixtures/fixtureTypes";
import EditMatchEventModal from "./EditMatchEventModal";
import { changeDraft, EMPTY_DRAFT, EventDraft } from "./MatchEventForm";

// The first antd modal render is slow when the whole suite runs at once.
jest.setTimeout(20000);

const mockUpdate = jest.fn();
jest.mock("../../../state/features/fixtures/fixturesSlice", () => ({
  useUpdateMatchEventMutation: () => [mockUpdate, { isLoading: false }],
}));

const SIDES = { homeTeamId: 1, homeTeamName: "Royal Blue", awayTeamId: 2, awayTeamName: "Royal Gold" };
const HOME = [
  { id: 11, name: "Ann Rahman" },
  { id: 12, name: "Ben Karim" },
  { id: 13, name: "Dev Saha" },
];
const AWAY = [
  { id: 21, name: "Cal Hossain" },
  { id: 22, name: "Eli Noor" },
];

const event = (extra: Partial<IMatchEvent> = {}): IMatchEvent => ({
  id: 5,
  matchId: 9,
  eventType: "GOAL",
  playerId: 11,
  playerName: "Ann Rahman",
  teamId: 1,
  teamName: "Royal Blue",
  eventTime: 23,
  ...extra,
});

const onClose = jest.fn();
const open = (recorded: IMatchEvent) =>
  render(
    <EditMatchEventModal
      event={recorded}
      matchId={9}
      sides={SIDES}
      homeTeamPlayers={HOME}
      awayTeamPlayers={AWAY}
      onClose={onClose}
    />
  );

const group = (name: string) => screen.getByRole("group", { name });
const pick = (groupName: string, option: string) =>
  fireEvent.click(within(group(groupName)).getByRole("button", { name: option }));
const picked = (groupName: string) =>
  within(group(groupName))
    .queryAllByRole("button")
    .filter((button) => button.getAttribute("aria-pressed") === "true")
    .map((button) => button.textContent);
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
const proxyButton = () => screen.queryByRole("button", { name: /Proxy player$/ });
const sent = () => mockUpdate.mock.calls[mockUpdate.mock.calls.length - 1][0];

beforeEach(() => {
  mockUpdate.mockReset();
  mockUpdate.mockReturnValue({ unwrap: () => Promise.resolve({}) });
  onClose.mockReset();
});

describe("changeDraft", () => {
  const goal: EventDraft = { eventType: "GOAL", teamId: 1, playerId: 11, proxy: false, assistId: 12, minute: 23 };
  const proxyGoal: EventDraft = { ...goal, playerId: null, proxy: true };

  it("drops the players picked from a team once another is picked", () => {
    expect(changeDraft(goal, { teamId: 2 })).toEqual({ ...goal, teamId: 2, playerId: null, assistId: null });
  });

  it("keeps them when the same team is picked again", () => {
    expect(changeDraft(goal, { teamId: 1 })).toEqual(goal);
  });

  it("drops the assist from anything but a goal", () => {
    expect(changeDraft(goal, { eventType: "OWN_GOAL" })).toEqual({ ...goal, eventType: "OWN_GOAL", assistId: null });
  });

  it("drops the assist once its player becomes the scorer", () => {
    expect(changeDraft(goal, { playerId: 12 })).toEqual({ ...goal, playerId: 12, assistId: null });
  });

  it("starts from nothing picked", () => {
    expect(changeDraft(EMPTY_DRAFT, { eventType: "GOAL" })).toEqual({ ...EMPTY_DRAFT, eventType: "GOAL" });
  });

  it("hands the goal to a proxy in place of its scorer, keeping the assist", () => {
    expect(changeDraft(goal, { proxy: true })).toEqual(proxyGoal);
  });

  it("hands a proxy's goal back to a player", () => {
    expect(changeDraft(proxyGoal, { playerId: 13 })).toEqual({ ...goal, playerId: 13 });
  });

  it("keeps the proxy on an own goal", () => {
    expect(changeDraft(proxyGoal, { eventType: "OWN_GOAL" })).toEqual({ ...proxyGoal, eventType: "OWN_GOAL", assistId: null });
  });

  it("drops the proxy from anything but a goal or an own goal", () => {
    expect(changeDraft(proxyGoal, { eventType: "YELLOW_CARD" })).toEqual({
      ...proxyGoal,
      eventType: "YELLOW_CARD",
      proxy: false,
      assistId: null,
    });
  });

  it("drops the proxy once another team is picked", () => {
    expect(changeDraft(proxyGoal, { teamId: 2 })).toEqual({ ...proxyGoal, teamId: 2, proxy: false, assistId: null });
  });
});

describe("EditMatchEventModal", () => {
  it("opens on the event as it was recorded", () => {
    open(event());

    expect(screen.getByText("Edit goal")).toBeInTheDocument();
    expect(picked("Event type")).toEqual(["Goal"]);
    expect(picked("Team")).toEqual(["Royal Blue"]);
    expect(picked("Player")).toEqual(["Ann Rahman"]);
    expect(picked("Assist")).toEqual([]);
    expect(screen.getByRole("spinbutton", { name: "Minute" })).toHaveValue("23");
  });

  it("adds the assist a goal was recorded without", async () => {
    open(event());

    pick("Assist", "Ben Karim");
    save();

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(sent()).toEqual({
      matchId: 9,
      eventId: 5,
      body: { eventTime: 23, eventType: "GOAL", teamId: 1, playerId: 11, relatedPlayerId: 12 },
    });
  });

  it("does not offer the scorer as their own assist", () => {
    open(event());

    expect(within(group("Assist")).queryByRole("button", { name: "Ann Rahman" })).not.toBeInTheDocument();
  });

  it("sends no assist once a goal becomes an own goal", async () => {
    open(event({ relatedPlayerId: 12, relatedPlayerName: "Ben Karim" }));
    expect(picked("Assist")).toEqual(["Ben Karim"]);

    pick("Event type", "Own goal");

    expect(screen.queryByRole("group", { name: "Assist" })).not.toBeInTheDocument();
    save();
    await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
    expect(sent().body).toEqual({ eventTime: 23, eventType: "OWN_GOAL", teamId: 1, playerId: 11, relatedPlayerId: null });
  });

  it("waits for a player from the other side once the team changes", async () => {
    open(event());

    pick("Team", "Royal Gold");

    expect(picked("Player")).toEqual([]);
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
    pick("Player", "Cal Hossain");
    fireEvent.change(screen.getByRole("spinbutton", { name: "Minute" }), { target: { value: "31" } });
    save();
    await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
    expect(sent().body).toEqual({ eventTime: 31, eventType: "GOAL", teamId: 2, playerId: 21, relatedPlayerId: null });
  });

  it("turns a card into another one for the same player", async () => {
    open(event({ eventType: "YELLOW_CARD", eventTime: 40 }));

    pick("Event type", "Red card");
    save();

    await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
    expect(sent().body).toEqual({ eventTime: 40, eventType: "RED_CARD", teamId: 1, playerId: 11, relatedPlayerId: null });
  });

  it("still shows a player who has since left the squad", () => {
    open(event({ playerId: 19, playerName: "Old Timer" }));

    expect(picked("Player")).toEqual(["Old Timer"]);
  });

  it("corrects only the minute of a second yellow's red card", async () => {
    open(event({ eventType: "RED_CARD", details: "AUTO_SECOND_YELLOW", eventTime: 55 }));

    expect(screen.queryByRole("group", { name: "Event type" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Player" })).not.toBeInTheDocument();
    expect(screen.getByText(/edit that yellow card/)).toBeInTheDocument();
    fireEvent.change(screen.getByRole("spinbutton", { name: "Minute" }), { target: { value: "57" } });
    save();

    await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
    expect(sent().body).toEqual({ eventTime: 57 });
  });

  it("corrects only the minute of kick-off", async () => {
    open(event({ eventType: "MATCH_STARTED", playerId: null, playerName: null, teamId: null, eventTime: 0 }));

    expect(screen.queryByRole("group", { name: "Team" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("spinbutton", { name: "Minute" }), { target: { value: "2" } });
    save();

    await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
    expect(sent().body).toEqual({ eventTime: 2 });
  });

  it("hands a goal to a proxy: no player, the team-mate's assist kept", async () => {
    open(event({ relatedPlayerId: 12, relatedPlayerName: "Ben Karim" }));

    fireEvent.click(proxyButton()!);

    expect(proxyButton()).toHaveAttribute("aria-pressed", "true");
    expect(picked("Player")).toEqual([]);
    // With no player scoring, anyone in the squad may have assisted.
    expect(within(group("Assist")).getByRole("button", { name: "Ann Rahman" })).toBeInTheDocument();
    expect(picked("Assist")).toEqual(["Ben Karim"]);
    save();
    await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
    expect(sent().body).toEqual({ eventTime: 23, eventType: "GOAL", teamId: 1, proxy: true, relatedPlayerId: 12 });
  });

  it("opens a proxy's goal as one and gives it to a player", async () => {
    open(event({ playerId: null, playerName: null, proxy: true }));

    expect(screen.getByText(/· Proxy player/)).toBeInTheDocument();
    expect(proxyButton()).toHaveAttribute("aria-pressed", "true");
    expect(picked("Player")).toEqual([]);
    pick("Player", "Dev Saha");

    expect(proxyButton()).toHaveAttribute("aria-pressed", "false");
    save();
    await waitFor(() => expect(mockUpdate).toHaveBeenCalled());
    expect(sent().body).toEqual({ eventTime: 23, eventType: "GOAL", teamId: 1, playerId: 13, relatedPlayerId: null });
  });

  it("asks for a player once a proxy's goal becomes a card", () => {
    open(event({ playerId: null, playerName: null, proxy: true }));

    pick("Event type", "Yellow card");

    expect(proxyButton()).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled();
  });

  it("keeps the dialog open with the server's reason when a correction is refused", async () => {
    mockUpdate.mockReturnValue({
      unwrap: () => Promise.reject({ status: 409, data: { message: "Player already has a red card in this match" } }),
    });
    open(event({ eventType: "YELLOW_CARD" }));

    save();

    expect(await screen.findByText("Player already has a red card in this match")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });
});
