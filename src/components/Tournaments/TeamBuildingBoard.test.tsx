import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import TeamBuildingBoard from "./TeamBuildingBoard";
import { BenchPlayer } from "./Atoms/PlayerBench";
import { Team } from "./tournamentTypes";

// The squad cards read the signed-in roles to decide who may change a squad.
let mockRoles: string[] = ["COORDINATOR"];
jest.mock("react-redux", () => ({
    useSelector: (select: (state: unknown) => unknown) => select({ loginInfo: { roles: mockRoles } }),
}));
jest.mock("../../utils/playerPhotoUtils", () => ({ toAbsolutePlayerPhotoUrl: () => undefined }));
jest.mock("./Formation/TeamFormationPanel", () => () => null);
jest.mock("./Atoms/TeamSheetExport", () => () => <button type="button">Team sheet</button>);

const KEEPER = {
    id: 501,
    playerId: 11,
    playerName: "Rafid Hasan",
    playingPosition: "GOALKEEPER",
    isCaptain: true,
    teamPlayerRole: "CAPTAIN",
    jerseyNumber: 10,
};
const TEAMS: Team[] = [
    { teamId: 1, teamName: "Team A", players: [KEEPER, { id: 502, playerId: 12, playerName: "Ayan Chowdhury" }] },
    { teamId: 2, teamName: "Team B", players: [] },
];
const BENCH: BenchPlayer[] = [
    { playerId: 21, playerName: "Nafis Iqbal", employeeId: "11305" },
    { playerId: 22, playerName: "Tanvir Ahmed", employeeId: "11306", comments: "Late by 10 min" },
];

const handlers = () => ({
    handleAddPlayerToTeam: jest.fn(),
    handleRemovePlayer: jest.fn(),
    handleRenameTeam: jest.fn(),
    handleUploadTeamLogo: jest.fn(),
    handleRemoveTeam: jest.fn(),
});

const board = (props: Partial<React.ComponentProps<typeof TeamBuildingBoard>> = {}) => {
    const h = handlers();
    render(
        <TeamBuildingBoard
            teams={TEAMS}
            players={BENCH}
            canManage
            tournament={{ name: "Weekly 15.12.2026", teamSize: 6 }}
            createTeam={<button type="button">Add Team</button>}
            {...h}
            {...props}
        />
    );
    return h;
};

const bench = () => screen.getByRole("region", { name: "Available players" });
const squads = () => screen.getByRole("region", { name: "Squads" });

beforeEach(() => {
    mockRoles = ["COORDINATOR"];
});

describe("TeamBuildingBoard", () => {
    it("shows the players still to place beside the squads, each squad against the players a side", () => {
        board();

        expect(within(bench()).getByText("Nafis Iqbal")).toBeInTheDocument();
        expect(within(bench()).getByText("Tanvir Ahmed")).toBeInTheDocument();
        expect(within(squads()).getByText("Rafid Hasan")).toBeInTheDocument();
        expect(within(squads()).getByTitle("Confirmed players in a squad")).toHaveTextContent("2 of 4 placed");
        expect(within(squads()).getByLabelText("2 of 6 players a side")).toHaveTextContent("2/6");
        expect(within(squads()).getByLabelText("0 of 6 players a side")).toHaveTextContent("0/6");
    });

    it("puts an available player in the squad picked from the + beside their name", async () => {
        const h = board();

        fireEvent.click(screen.getByRole("button", { name: "Add Nafis Iqbal to a squad" }));
        fireEvent.click(await screen.findByRole("menuitem", { name: /^Team B/ }));

        expect(h.handleAddPlayerToTeam).toHaveBeenCalledWith("UNASSIGNED", 2, 21);
    });

    it("moves a squad player to another squad as they are: keeper, captain and shirt go with them", async () => {
        const h = board();

        fireEvent.click(screen.getByRole("button", { name: "Options for Rafid Hasan" }));
        fireEvent.click(await screen.findByRole("menuitem", { name: "Team B" }));

        expect(h.handleAddPlayerToTeam).toHaveBeenCalledWith("GOALKEEPER", 2, 11, 501, true, "CAPTAIN", 10, 1);
    });

    it("finds an available player by name", () => {
        board();

        fireEvent.change(screen.getByRole("textbox", { name: "Search available players" }), { target: { value: "tanv" } });

        expect(within(bench()).getByText("Tanvir Ahmed")).toBeInTheDocument();
        expect(within(bench()).queryByText("Nafis Iqbal")).not.toBeInTheDocument();
    });

    it("shows someone who cannot change the squads no tools to change them with", () => {
        mockRoles = ["PLAYER"];
        board({ canManage: false });

        expect(screen.queryByRole("button", { name: /to a squad$/ })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /^Options for/ })).not.toBeInTheDocument();
        expect(within(bench()).getByText("Nafis Iqbal")).toBeInTheDocument();
    });

    it("starts a coordinator with no squads from adding one, and holds the players until then", () => {
        board({ teams: [] });

        expect(within(squads()).getByText("No squads yet")).toBeInTheDocument();
        expect(within(squads()).getByRole("button", { name: "Add Team" })).toBeInTheDocument();
        expect(within(bench()).getByText("Add a squad first, then place them.")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /to a squad$/ })).not.toBeInTheDocument();
    });
});
