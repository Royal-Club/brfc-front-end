import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import RankingsNav, { NavView } from "./RankingsNav";

type Key = "points" | "potm" | "goals";

const VIEWS: Array<NavView<Key>> = [
    { key: "points", label: "Overview", icon: null },
    { key: "potm", label: "Player of the Month", icon: null, count: 2, countLabel: "2 months need a decision" },
    { key: "goals", label: "Goals", icon: null },
];

describe("RankingsNav", () => {
    it("lists the views, the one on show marked as the current page", () => {
        render(<RankingsNav views={VIEWS} current="goals" onOpen={jest.fn()} />);

        const nav = within(screen.getByRole("navigation", { name: "Rankings views" }));
        expect(nav.getAllByRole("button").map((b) => b.textContent)).toEqual(["Overview", "Player of the Month2", "Goals"]);
        expect(nav.getByRole("button", { name: "Goals" })).toHaveAttribute("aria-current", "page");
        expect(nav.getByRole("button", { name: "Overview" })).not.toHaveAttribute("aria-current");
    });

    it("opens a view by its key", () => {
        const onOpen = jest.fn();
        render(<RankingsNav views={VIEWS} current="points" onOpen={onOpen} />);
        fireEvent.click(screen.getByRole("button", { name: "Goals" }));
        expect(onOpen).toHaveBeenCalledWith("goals");
    });

    it("reads out what waits in a view with its name, the count shown beside it", () => {
        render(<RankingsNav views={VIEWS} current="points" onOpen={jest.fn()} />);
        const potm = screen.getByRole("button", { name: "Player of the Month, 2 months need a decision" });
        expect(within(potm).getByText("2")).toHaveAttribute("title", "2 months need a decision");
    });
});
