import { DASHBOARD, menuKeyFor } from "./menuKey";

describe("the menu entry to highlight", () => {
    it("is the dashboard at home, and at the dashboard's old address", () => {
        expect(menuKeyFor("/")).toBe(DASHBOARD);
        expect(menuKeyFor("/dashboard")).toBe(DASHBOARD);
        expect(menuKeyFor("/rankings")).toBe(DASHBOARD);
    });

    it("is the dashboard on a player's points page", () => {
        expect(menuKeyFor("/rankings/players/12")).toBe(DASHBOARD);
    });

    it("is the section's own on its detail pages", () => {
        expect(menuKeyFor("/tournaments/team-building/4")).toBe("/tournaments");
        expect(menuKeyFor("/resources/7")).toBe("/resources");
    });

    it("is the page's own everywhere else", () => {
        expect(menuKeyFor("/club-finances")).toBe("/club-finances");
        expect(menuKeyFor("/ac/reports/financial-health")).toBe("/ac/reports/financial-health");
        // Only a page under a section is the section's, not one that merely starts with its name.
        expect(menuKeyFor("/tournaments-archive")).toBe("/tournaments-archive");
    });
});
