import React from "react";
import { render, screen, within } from "@testing-library/react";
import PlayerStatBoard from "./PlayerStatBoard";

const line = (key: string, count: number) => ({ key, label: key, unitPoints: 1, countsForMotm: false, count, points: count, note: null });

const LINES = [
    line("PARTICIPATION", 32),
    line("WIN", 8),
    line("DRAW", 16),
    line("CLEAN_SHEET", 10),
    line("GOAL", 11),
    line("ASSIST", 8),
    line("MOTM", 1),
];

const group = (name: string) => screen.getByRole("group", { name });

describe("PlayerStatBoard", () => {
    it("sets out the record: played, won, drawn and lost, the win rate and points a match", () => {
        render(<PlayerStatBoard lines={LINES} points={114} />);

        expect(screen.getByRole("region", { name: "All-time record" })).toBeInTheDocument();
        expect(screen.getByRole("img", { name: "8 won, 16 drawn, 8 lost" })).toBeInTheDocument();
        const record = group("Record");
        expect(record).toHaveTextContent("32played");
        expect(record).toHaveTextContent("25% won");
        expect(record).toHaveTextContent("3.6 pts a match");
        expect(record).toHaveTextContent("1 Man of the Match");
    });

    it("gives attack and defence numbers with their rates", () => {
        render(<PlayerStatBoard lines={LINES} points={114} />);

        expect(group("Attack")).toHaveTextContent("Goals110.34 a match");
        expect(group("Attack")).toHaveTextContent("Assists80.25 a match");
        expect(group("Attack")).toHaveTextContent("Hat-tricks0");
        expect(group("Defence")).toHaveTextContent("Clean sheets1031% of matches");
    });

    it("marks a record without a card or an own goal as clean", () => {
        const { rerender } = render(<PlayerStatBoard lines={LINES} points={114} />);
        expect(within(group("Discipline")).getByText("Clean record")).toBeInTheDocument();

        rerender(<PlayerStatBoard lines={[...LINES, line("YELLOW_CARD", 2)]} points={112} />);
        expect(screen.queryByText("Clean record")).not.toBeInTheDocument();
        expect(group("Discipline")).toHaveTextContent("Yellow2");
    });

    it("shows a player yet to play without a bar or a clean record", () => {
        render(<PlayerStatBoard lines={[]} points={0} />);

        expect(screen.queryByRole("img")).not.toBeInTheDocument();
        expect(group("Record")).toHaveTextContent("0% won");
        expect(group("Record")).toHaveTextContent("0.0 pts a match");
        expect(screen.queryByText("Clean record")).not.toBeInTheDocument();
    });
});
