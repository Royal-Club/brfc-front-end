import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Players from "./Players";

let mockRoles: string[] = ["ADMIN"];

const mockPlayers = [
  {
    id: 1, name: "Amy Admin", email: "amy@example.com", employeeId: "11301", mobileNo: "01711-000001",
    skypeId: "", active: true, playingPosition: "GOALKEEPER", roles: [{ id: 1, name: "ADMIN" }],
  },
  {
    id: 2, name: "Bob Back", email: "bob@example.com", employeeId: "11302", mobileNo: "01722000002",
    skypeId: "live.cid.abc", active: true, playingPosition: "RIGHT_BACK", gkEligible: false,
  },
  {
    id: 3, name: "Cal Gone", email: "cal@example.com", employeeId: "11303", mobileNo: "",
    skypeId: "", active: false, playingPosition: "STRIKER",
  },
];

jest.mock("react-redux", () => ({
  useSelector: (select: (state: unknown) => unknown) => select({ loginInfo: { roles: mockRoles, userId: "1" } }),
}));

jest.mock("../../state/features/player/playerSlice", () => ({
  useGetPlayersQuery: () => ({ data: { content: mockPlayers }, isLoading: false, isError: false, refetch: () => undefined }),
}));

jest.mock("../../state/features/player/playerPauseSlice", () => ({
  useGetOpenPausesQuery: (_: unknown, { skip }: { skip: boolean }) => ({
    data: skip ? undefined : { content: [{ id: 9, playerId: 3, fromMonth: "2026-10-01", reason: "INJURY" }] },
  }),
}));

// They pull in the store through their own requests; neither is opened here.
jest.mock("../../utils/playerPhotoUtils", () => ({ toAbsolutePlayerPhotoUrl: () => undefined }));
jest.mock("./PlayerPauseModal", () => () => null);
jest.mock("./ResetPasswordModal", () => () => null);

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/players"]}>
      <Routes>
        <Route path="/players" element={<Players />} />
        <Route path="/players/:id/edit" element={<p>Edit page</p>} />
        <Route path="/player" element={<p>Add page</p>} />
      </Routes>
    </MemoryRouter>,
  );

const board = () => within(screen.getByRole("group", { name: "Filter players" }));
// Each card's first link is the name; a phone link may follow it.
const namesIn = (list: HTMLElement) =>
  within(list)
    .getAllByRole("listitem")
    .map((card) => within(card).getAllByRole("link")[0].textContent);

beforeEach(() => {
  mockRoles = ["ADMIN"];
});

describe("Players", () => {
  it("lists the squad and the former members under their own headings", () => {
    renderPage();
    expect(namesIn(screen.getByRole("list", { name: /active squad/i }))).toEqual(["Amy Admin", "Bob Back"]);
    expect(namesIn(screen.getByRole("list", { name: /inactive/i }))).toEqual(["Cal Gone"]);
    expect(board().getByRole("button", { name: "3 All" })).toHaveAttribute("aria-pressed", "true");
    expect(board().getByRole("button", { name: "1 On hold" })).toBeInTheDocument();
    expect(board().getByRole("button", { name: "1 No GK" })).toBeInTheDocument();
  });

  it("filters from the scoreboard, and a second click shows everyone again", () => {
    renderPage();
    fireEvent.click(board().getByRole("button", { name: "1 Inactive" }));
    // One group left, so no headings.
    expect(screen.queryByRole("heading", { name: /active squad/i })).not.toBeInTheDocument();
    expect(namesIn(screen.getByRole("list", { name: "Players" }))).toEqual(["Cal Gone"]);

    fireEvent.click(board().getByRole("button", { name: "1 Inactive" }));
    expect(screen.getAllByRole("link", { name: /amy|bob|cal/i })).toHaveLength(3);
  });

  it("filters by line of the team", () => {
    renderPage();
    fireEvent.click(screen.getByRole("button", { name: "DEF 1" }));
    expect(namesIn(screen.getByRole("list", { name: "Players" }))).toEqual(["Bob Back"]);
  });

  it("finds a phone number typed with dashes", () => {
    renderPage();
    fireEvent.change(screen.getByPlaceholderText(/search name/i), { target: { value: "0172-200" } });
    expect(namesIn(screen.getByRole("list", { name: "Players" }))).toEqual(["Bob Back"]);
  });

  it("says what was searched for when nothing matches, and clears it", () => {
    renderPage();
    fireEvent.change(screen.getByPlaceholderText(/search name/i), { target: { value: "zzz" } });
    expect(screen.getByText('No players match "zzz".')).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear search" }));
    expect(screen.getAllByRole("link", { name: /amy|bob|cal/i })).toHaveLength(3);
  });

  it("gives admins the edit controls and the admin-only flags", () => {
    renderPage();
    expect(screen.getByText("No GK", { selector: ".pl-tag" })).toBeInTheDocument();
    expect(screen.getByText("On hold", { selector: ".pl-tag" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit Bob Back" }));
    expect(screen.getByText("Edit page")).toBeInTheDocument();
  });

  it("shows members the list without admin controls", () => {
    mockRoles = ["PLAYER"];
    renderPage();
    expect(board().getAllByRole("button")).toHaveLength(3);
    expect(screen.queryByRole("button", { name: /^edit /i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add player" })).not.toBeInTheDocument();
    expect(screen.queryByText("No GK", { selector: ".pl-tag" })).not.toBeInTheDocument();
    // Contact stays visible to everyone: Bob's MS Teams ID can be copied.
    expect(screen.getByRole("button", { name: "Copy Bob Back's MS Teams ID" })).toBeInTheDocument();
  });
});
