import React from "react";
import { render, screen, within } from "@testing-library/react";
import LitTiles from "./LitTiles";

describe("LitTiles", () => {
    it("lists each number on its tile with its label and note, lit in its colour", () => {
        render(
            <LitTiles
                label="Points in numbers"
                className="rk-kpit--4"
                tiles={[
                    { icon: <span />, tone: "#E2B93B", label: "All-time points", value: 114, extra: <span>#3 of 89</span> },
                    { icon: <span />, tone: "#9B7BFF", ink: "#B9A2FF", label: "Player of the Month", value: 0 },
                ]}
            />,
        );

        const list = screen.getByRole("list", { name: "Points in numbers" });
        expect(list).toHaveClass("rk-kpit", "rk-kpit--4");
        const [points, potm] = within(list).getAllByRole("listitem");
        expect(points).toHaveTextContent("All-time points114#3 of 89");
        expect(points.style.getPropertyValue("--tone")).toBe("#E2B93B");
        expect(points.style.getPropertyValue("--ink")).toBe("#E2B93B");
        expect(potm).toHaveTextContent("Player of the Month0");
        expect(potm.style.getPropertyValue("--ink")).toBe("#B9A2FF");
    });
});
