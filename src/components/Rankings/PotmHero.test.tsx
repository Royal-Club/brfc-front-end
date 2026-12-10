import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { IRankingRow } from "../../state/features/points/pointsTypes";
import PotmHero, { HeroPodium, heroPodium } from "./PotmHero";

const row = (playerId: number, playerName: string, points: number, overrides: Partial<IRankingRow> = {}): IRankingRow => ({
    position: playerId,
    rank: playerId,
    tied: false,
    adminOrder: null,
    playerId,
    playerName,
    playingPosition: "STRIKER",
    points,
    individualPoints: points,
    matches: 4,
    wins: 2,
    draws: 1,
    losses: 1,
    cleanSheets: 0,
    goals: 3,
    assists: 1,
    hatTricks: 0,
    penaltySaves: 0,
    motmAwards: 1,
    yellowCards: 0,
    redCards: 0,
    ownGoals: 0,
    ...overrides,
});

const rows = [row(11, "Rafid Hasan", 45), row(12, "Ayan Chowdhury", 39), row(13, "Tanin Ahmed", 35), row(14, "Fourth Player", 20)];

/** Renders the stage; its places come back in document order, each labelled with its position. */
const renderHero = (podium: HeroPodium, photos: Record<number, string | undefined> = {}, onPlayer = jest.fn()) => {
    render(<PotmHero podium={podium} photos={photos} onPlayer={onPlayer} />);
    return { places: screen.getAllByLabelText(/^[123]\. /), onPlayer };
};

describe("PotmHero podium", () => {
    it("puts the month's best three on the podium, first to third, from the data", () => {
        const { places } = renderHero(heroPodium("2026-12", null, rows, 6, true));

        // First, second and third in the markup; the stylesheet stands second left of the winner.
        expect(places).toHaveLength(3);
        expect(places[0]).toHaveClass("rk-hp--1");
        expect(places[1]).toHaveClass("rk-hp--2");
        expect(places[2]).toHaveClass("rk-hp--3");
        expect(places[0]).toHaveTextContent("Rafid Hasan");
        expect(places[0]).toHaveTextContent("45 Points");
        expect(places[1]).toHaveTextContent("Ayan Chowdhury");
        expect(places[1]).toHaveTextContent("39 Points");
        expect(places[2]).toHaveTextContent("Tanin Ahmed");
        expect(places[2]).toHaveTextContent("35 Points");
        expect(screen.queryByText("Fourth Player")).not.toBeInTheDocument();
    });

    it("shows a published award's podium by position, not by the order it arrives in", () => {
        const award = {
            status: "PUBLISHED",
            matchesCounted: 8,
            publishedAt: "2026-12-01T10:00:00",
            podium: [row(13, "Tanin Ahmed", 35, { position: 3 }), row(11, "Rafid Hasan", 45, { position: 1 }), row(12, "Ayan Chowdhury", 39, { position: 2 })],
        } as unknown as Parameters<typeof heroPodium>[1];
        const { places } = renderHero(heroPodium("2026-11", award, undefined, 0, false));

        expect(places[0]).toHaveTextContent("Rafid Hasan");
        expect(places[1]).toHaveTextContent("Ayan Chowdhury");
        expect(places[2]).toHaveTextContent("Tanin Ahmed");
    });

    it("waits with an empty place when fewer than three have played", () => {
        const { places } = renderHero(heroPodium("2026-12", null, rows.slice(0, 1), 1, true));

        expect(places).toHaveLength(3);
        expect(places[0]).toHaveTextContent("Rafid Hasan");
        expect(places[1]).toHaveClass("rk-hp--vacant");
        expect(places[1]).toHaveTextContent("Nobody yet");
        expect(places[2]).toHaveClass("rk-hp--vacant");
        // A place nobody holds is not a button.
        expect(screen.getAllByRole("button")).toHaveLength(1);
    });

    it("keeps the stage with every place waiting when the month has no ranking", () => {
        const { places } = renderHero(heroPodium("2026-12", null, [], 0, true));

        expect(screen.getByText(/No completed matches this month yet/)).toBeInTheDocument();
        expect(places).toHaveLength(3);
        places.forEach((p) => expect(p).toHaveClass("rk-hp--vacant"));
        expect(screen.queryAllByRole("button")).toHaveLength(0);
    });

    it("shows the player's photo, and their initials when there is none or it fails to load", () => {
        const { places } = renderHero(heroPodium("2026-12", null, rows, 6, true), {
            11: "https://example.test/rafid.jpg",
            12: "https://example.test/broken.jpg",
        });

        expect(within(places[0]).getByRole("img")).toHaveAttribute("src", "https://example.test/rafid.jpg");
        expect(within(places[0]).queryByText("RH")).not.toBeInTheDocument();

        fireEvent.error(within(places[1]).getByRole("img"));
        expect(within(places[1]).queryByRole("img")).not.toBeInTheDocument();
        expect(within(places[1]).getByText("AC")).toBeInTheDocument();

        expect(within(places[2]).queryByRole("img")).not.toBeInTheDocument();
        expect(within(places[2]).getByText("TA")).toBeInTheDocument();
    });

    it("keeps a long name whole and opens the player on a click", () => {
        const long = "Abdullah Al Mamun Chowdhury Siddiqui";
        const { places, onPlayer } = renderHero(heroPodium("2026-12", null, [row(21, long, 31), ...rows.slice(1)], 6, true));

        expect(within(places[0]).getByText(long)).toBeInTheDocument();
        fireEvent.click(places[0]);
        expect(onPlayer).toHaveBeenCalledWith(21);
    });

    it("marks players level on points while the month runs", () => {
        const { places } = renderHero(heroPodium("2026-12", null, [rows[0], rows[1], row(13, "Tanin Ahmed", 35, { tied: true })], 6, true));

        expect(within(places[2]).getByText("Level")).toBeInTheDocument();
    });
});
