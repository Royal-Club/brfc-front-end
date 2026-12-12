import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import PodiumChase from "./PodiumChase";
import { HeroPodium } from "./PotmHero";
import { rankingRow } from "./testFixtures";

const ROWS = [
    rankingRow(1, "Md. Shofiuddin", { rank: 1, position: 1, points: 23 }),
    rankingRow(2, "Bhuyan Md Anowarul Karim", { rank: 2, position: 2, points: 19 }),
    rankingRow(3, "Amir Hossain", { rank: 3, position: 3, points: 17 }),
    rankingRow(4, "Kamalesh Roy", { rank: 4, position: 4, points: 16 }),
    rankingRow(5, "Rabiul Islam Sujon", { rank: 5, position: 5, points: 14 }),
    rankingRow(6, "Aktaruzzaman Rakib", { rank: 6, position: 6, points: 23 - 12 }),
];

const podium = (state: HeroPodium["state"] = "live"): HeroPodium => ({ month: "2026-12", state, places: ROWS.slice(0, 3), matches: 6 });

const chase = (extra: Partial<React.ComponentProps<typeof PodiumChase>> = {}) =>
    render(<PodiumChase podium={podium()} rows={ROWS} photos={{}} onPlayer={jest.fn()} {...extra} />);

const lines = () => within(screen.getByRole("list")).getAllByRole("button");

describe("PodiumChase", () => {
    it("lines up second to fourth with how far each is short of first place", () => {
        chase();

        expect(screen.getByRole("region", { name: "Chasing the Podium" })).toBeInTheDocument();
        expect(lines().map((b) => b.getAttribute("aria-label"))).toEqual([
            "2. Bhuyan Md Anowarul Karim, 19 points, 4 short of first place",
            "3. Amir Hossain, 17 points, 6 short of first place",
            "4. Kamalesh Roy, 16 points, 7 short of first place",
        ]);
        expect(screen.getByText("+4 to #1")).toBeInTheDocument();
    });

    it("draws each chaser's points as a bar against the leader's", () => {
        chase();
        const [second] = screen.getAllByTestId("chase-bar");
        expect(parseFloat(second.style.width)).toBeCloseTo((19 / 23) * 100, 3);
    });

    it("adds the signed-in player further down, and opens a player's points", () => {
        const onPlayer = jest.fn();
        chase({ meId: 6, onPlayer });

        expect(lines()).toHaveLength(4);
        expect(lines()[3]).toHaveClass("is-me");
        expect(screen.getByText("+12 to #1")).toBeInTheDocument();
        fireEvent.click(lines()[1]);
        expect(onPlayer).toHaveBeenCalledWith(3);
    });

    it("leaves the signed-in player out when they lead", () => {
        chase({ meId: 1 });
        expect(lines()).toHaveLength(3);
    });

    it("speaks of the gap behind the winner once the month is published", () => {
        chase({ podium: podium("final") });
        expect(screen.getByRole("region", { name: "Behind the winner" })).toBeInTheDocument();
    });

    it("waits for the first match", () => {
        chase({ rows: [] });
        expect(screen.getByText("The race starts with the first completed match.")).toBeInTheDocument();
    });
});
