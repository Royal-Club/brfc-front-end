import React from "react";
import { render, screen, within } from "@testing-library/react";
import "@testing-library/jest-dom";
import SquadReadiness, { readinessOf } from "./SquadReadiness";
import { Player, Team } from "../tournamentTypes";

const player = (playerId: number, extra: Partial<Player> = {}): Player => ({
    playerId,
    playerName: `Player ${playerId}`,
    playingPosition: "UNASSIGNED",
    ...extra,
});

const team = (teamId: number, players: Player[]): Team => ({ teamId, teamName: `Team ${teamId}`, players });

const TEAMS = [
    team(1, [player(1, { playingPosition: "GOALKEEPER" }), player(2, { isCaptain: true }), player(3)]),
    team(2, [player(4), player(5, { isCaptain: true })]),
];

describe("readinessOf", () => {
    it("counts the squads, the placed players, and the squads with a keeper and a captain", () => {
        expect(readinessOf(TEAMS, 4).map(({ key, value, of }) => ({ key, value, of }))).toEqual([
            { key: "squads", value: 2, of: undefined },
            { key: "placed", value: 5, of: 9 },
            { key: "keepers", value: 1, of: 2 },
            { key: "captains", value: 2, of: 2 },
        ]);
    });

    it("leaves keepers and captains out until there is a squad", () => {
        expect(readinessOf([], 7).map(({ key, value, of }) => ({ key, value, of }))).toEqual([
            { key: "squads", value: 0, of: undefined },
            { key: "placed", value: 0, of: 7 },
        ]);
    });
});

describe("SquadReadiness", () => {
    it("shows each count against its target", () => {
        render(<SquadReadiness teams={TEAMS} available={4} />);

        const board = screen.getByRole("list", { name: "Squad readiness" });
        const cells = within(board).getAllByRole("listitem");
        // Contained rather than equal: the captain's armband icon carries a "C".
        ["Squads2", "Placed5/9", "Keepers1/2", "Captains2/2"].forEach((text, i) => expect(cells[i]).toHaveTextContent(text));
        expect(cells).toHaveLength(4);
        expect(screen.getByTitle("Squads with a goalkeeper picked")).not.toHaveClass("is-done");
        expect(screen.getByTitle("Squads with a captain picked")).toHaveClass("is-done");
    });

    it("never marks an empty count as done", () => {
        render(<SquadReadiness teams={[]} available={0} />);

        expect(screen.getByTitle("Confirmed players in a squad")).not.toHaveClass("is-done");
    });
});
