import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { ReplyPanel, SquadPanel, shirtsPerRow, squadShirts } from "./MatchdayHero";

/** The shirts on the pitch, by what each says on hover: decorative, so not in the accessibility tree. */
const shirts = () => screen.getAllByTitle(/^\d+\. |^No reply yet$|^Not joining$/).map((shirt) => shirt.getAttribute("title"));

const choice = (key: string, label: string, active = false) => ({ key, label, icon: null, color: "#43C46F", active, onSelect: jest.fn() });

describe("the squad's shirts", () => {
    it("puts those in first, then those still to answer, then those not joining", () => {
        expect(squadShirts(2, 1, 1, 4)).toEqual(["in", "in", "pending", "out"]);
    });

    it("counts a squad member missing from the replies as still to answer", () => {
        // The counts without the reply list: 3 in, nobody known to be out, 5 in the squad.
        expect(squadShirts(3, 0, 0, 5)).toEqual(["in", "in", "in", "pending", "pending"]);
    });

    it("never draws fewer shirts than replies", () => {
        expect(squadShirts(2, 2, 1, 3)).toHaveLength(5);
        expect(squadShirts(0, 0, 0, 0)).toEqual([]);
    });

    it("lays them out in even rows, none left alone", () => {
        expect(shirtsPerRow(22, 22)).toBe(22);
        expect(shirtsPerRow(22, 16)).toBe(11);
        expect(shirtsPerRow(45, 16)).toBe(15);
        expect(shirtsPerRow(22, 8)).toBe(8);
        expect(shirtsPerRow(5, 11)).toBe(5);
        expect(shirtsPerRow(0, 11)).toBe(1);
    });
});

describe("SquadPanel", () => {
    it("scores the players in, and draws a shirt for each of the squad, numbered in the order they said yes", () => {
        render(<SquadPanel confirmed={2} pending={3} notJoining={1} total={6} onOpen={jest.fn()} names={["Rafid Hasan", "Ayan Chowdhury"]} />);

        const pitch = screen.getByRole("progressbar", { name: "Share of the squad confirmed" });
        expect(pitch).toHaveAttribute("aria-valuenow", "33");
        expect(pitch).toHaveAttribute("aria-valuetext", "2 of 6 players confirmed");
        expect(screen.getByRole("region", { name: "Squad replies" })).toHaveTextContent("2/6Players in · 33%Waiting on 3 replies");

        expect(shirts()).toEqual(["1. Rafid Hasan", "2. Ayan Chowdhury", "No reply yet", "No reply yet", "No reply yet", "Not joining"]);
        expect(screen.getByTitle("1. Rafid Hasan")).toHaveClass("mdc-shirt--in");
        expect(screen.getByTitle("1. Rafid Hasan")).toHaveTextContent(/^1$/);
        expect(screen.getAllByTitle("No reply yet")[0]).toHaveClass("mdc-shirt--pending");
        expect(screen.getByTitle("Not joining")).toHaveClass("mdc-shirt--out");
    });

    it("counts the shirts past the most the pitch shows", () => {
        render(<SquadPanel confirmed={10} pending={45} notJoining={5} total={60} onOpen={jest.fn()} />);
        expect(shirts()).toHaveLength(48);
        expect(screen.getByText("+12")).toBeInTheDocument();
    });

    it("opens who is in a group", () => {
        const onOpen = jest.fn();
        render(<SquadPanel confirmed={2} pending={3} notJoining={1} total={6} onOpen={onOpen} />);
        fireEvent.click(screen.getByRole("button", { name: "3 pending. See who" }));
        expect(onOpen).toHaveBeenCalledWith("pending");
    });
});

describe("ReplyPanel", () => {
    it("is the match's ticket, the date on its stub and the answer stamped on it", () => {
        render(
            <ReplyPanel answer when="2026-12-15T12:30:00" dayPhrase="on Tue, 15 Dec" choices={[choice("t", "I'm in", true), choice("f", "I'm out")]} />,
        );

        const panel = screen.getByRole("region", { name: "Your reply" });
        expect(panel).toHaveClass("mdc-ticket");
        // 12:30 UTC is 18:30 on the 15th in Dhaka.
        expect(panel).toHaveTextContent(/^Admit oneTue15Dec/);
        expect(screen.getByText("I'm in", { selector: ".mdc-stamp" })).toHaveClass("mdc-stamp--in");
        expect(within(panel).getByRole("status")).toHaveTextContent("You're in. See you on the pitch!");
        expect(within(panel).getByRole("button", { name: "I'm in" })).toHaveAttribute("aria-pressed", "true");
    });

    it("stamps an answer of no as out, and nothing before an answer", () => {
        const { rerender } = render(
            <ReplyPanel answer={false} when="2026-12-15T12:30:00" dayPhrase="on Tue, 15 Dec" choices={[choice("f", "I'm out", true)]} />,
        );
        expect(screen.getByText("Out", { selector: ".mdc-stamp" })).toHaveClass("mdc-stamp--out");

        rerender(<ReplyPanel answer={null} when="2026-12-15T12:30:00" dayPhrase="on Tue, 15 Dec" choices={[choice("t", "I'm in")]} />);
        expect(screen.queryByText(/I'm in|Out/, { selector: ".mdc-stamp" })).toBeNull();
    });

    it("stays a plain panel without the match's date", () => {
        render(<ReplyPanel answer dayPhrase="today" choices={[choice("t", "I'm in", true)]} />);
        expect(screen.getByRole("region", { name: "Your reply" })).not.toHaveClass("mdc-ticket");
        expect(screen.queryByText("Admit one")).toBeNull();
    });
});
