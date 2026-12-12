import React from "react";
import { render, screen } from "@testing-library/react";
import { METALS } from "../Rankings/Laurel";
import AwardBadge from "./AwardBadge";
import { BADGE_DESIGNS, designFor } from "./badgeDesigns";

const badge = () => screen.getByRole("img");

describe("AwardBadge", () => {
    it("names the award and how often it was earned, with the count on the badge", () => {
        render(<AwardBadge type="MAN_OF_THE_MATCH" label="Man of the Match" count={7} />);

        expect(badge()).toHaveAccessibleName("Man of the Match, earned 7 times");
        expect(screen.getByText("×7")).toBeInTheDocument();
        // The ribbon carries the award's name in its two lines.
        expect(screen.getByText("MAN OF THE")).toBeInTheDocument();
        expect(screen.getByText("MATCH")).toBeInTheDocument();
    });

    it("shows no count for a badge earned once", () => {
        render(<AwardBadge type="PLAYER_OF_THE_DAY" label="Player of the Day" count={1} />);

        expect(badge()).toHaveAccessibleName("Player of the Day");
        expect(screen.queryByText(/^×/)).toBeNull();
    });

    it("draws a badge not earned yet in grey with a lock, and no count", () => {
        render(<AwardBadge type="PLAYER_OF_THE_WEEK" label="Player of the Week" count={3} locked />);

        expect(badge()).toHaveAccessibleName("Player of the Week, not earned yet");
        expect(badge()).toHaveClass("ab--locked");
        expect(screen.getByLabelText("lock")).toBeInTheDocument();
        expect(screen.queryByText("×3")).toBeNull();
    });

    it("gives each podium place its own metal", () => {
        const { rerender } = render(<AwardBadge type="PLAYER_OF_THE_MONTH" label="Player of the Month" tier={2} tierLabel="2nd place" />);
        expect(badge()).toHaveAccessibleName("Player of the Month, 2nd place");
        expect(badge().style.getPropertyValue("--ab-metal")).toBe(METALS[1].base);

        rerender(<AwardBadge type="PLAYER_OF_THE_MONTH" label="Player of the Month" tier={3} />);
        expect(badge().style.getPropertyValue("--ab-metal")).toBe(METALS[2].base);
    });

    it("puts the winner's face in the medallion, initials when there is no photo", () => {
        const { rerender } = render(<AwardBadge type="MAN_OF_THE_MATCH" label="Man of the Match" portrait={{ name: "Rafid Hasan" }} />);
        expect(screen.getByText("RH")).toBeInTheDocument();

        rerender(<AwardBadge type="MAN_OF_THE_MATCH" label="Man of the Match" portrait={{ src: "/p/11.jpg", name: "Rafid Hasan" }} />);
        expect(screen.getByRole("img", { name: "Man of the Match" })).toContainHTML('src="/p/11.jpg"');
        expect(screen.queryByText("RH")).toBeNull();
    });

    it("keeps the emblem on a locked badge, whoever the portrait is", () => {
        render(<AwardBadge type="MAN_OF_THE_MATCH" label="Man of the Match" portrait={{ name: "Rafid Hasan" }} locked />);
        expect(screen.queryByText("RH")).toBeNull();
    });

    it("renders a badge this page has no design for under its own name", () => {
        render(<AwardBadge type="GOAL_MILESTONE" label="Goal Milestone" tier={25} />);

        expect(badge()).toHaveAccessibleName("Goal Milestone");
        expect(badge()).toHaveClass("ab--slate");
        expect(screen.getByText("GOAL")).toBeInTheDocument();
        expect(screen.getByText("MILESTONE")).toBeInTheDocument();
    });

    it("puts a one-word tag on the ribbon in place of the name, still named in full, in the colour asked for", () => {
        render(<AwardBadge type="MAN_OF_THE_MATCH" label="Man of the Match" tag="MOTM" ribbon="amber" />);

        expect(badge()).toHaveAccessibleName("Man of the Match");
        expect(badge()).toHaveClass("ab--tag", "ab--amber");
        expect(screen.getByText("MOTM")).toBeInTheDocument();
        expect(screen.queryByText("MAN OF THE")).toBeNull();
    });

    it("stays out of the accessibility tree when decorative", () => {
        render(<AwardBadge type="PLAYER_OF_THE_DAY" label="Player of the Day" decorative />);
        expect(screen.queryByRole("img")).toBeNull();
    });
});

describe("badge designs", () => {
    it("has a design for every badge the server awards", () => {
        for (const type of ["MAN_OF_THE_MATCH", "PLAYER_OF_THE_DAY", "PLAYER_OF_THE_WEEK", "PLAYER_OF_THE_MONTH"]) {
            expect(BADGE_DESIGNS[type]).toBeDefined();
        }
    });

    it("splits an unknown badge's name over the ribbon's two lines", () => {
        expect(designFor("SCORING_STREAK", "Scoring Streak")).toMatchObject({ kicker: "Scoring", word: "Streak", emblem: "medal" });
        expect(designFor("HERO")).toMatchObject({ kicker: "", word: "hero" });
    });

    it("gives Player of the Month gold, silver and bronze by place, gold when the place is unknown", () => {
        const metal = BADGE_DESIGNS.PLAYER_OF_THE_MONTH.metal;
        expect([1, 2, 3].map(metal)).toEqual([0, 1, 2]);
        expect(metal(null)).toBe(0);
        expect(metal(9)).toBe(0);
    });
});
