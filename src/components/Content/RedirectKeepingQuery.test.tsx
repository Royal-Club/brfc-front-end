import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import RedirectKeepingQuery from "./RedirectKeepingQuery";

function Where() {
    const { pathname, search, hash } = useLocation();
    return <output>{`${pathname}${search}${hash}`}</output>;
}

const visit = (url: string) =>
    render(
        <MemoryRouter initialEntries={[url]}>
            <Routes>
                <Route path="/rankings" element={<RedirectKeepingQuery to="/dashboard" />} />
                <Route path="/dashboard" element={<Where />} />
            </Routes>
        </MemoryRouter>,
    );

describe("RedirectKeepingQuery", () => {
    it("opens the same view at the page's new address", () => {
        visit("/rankings?tab=potm&award=2026-11");
        expect(screen.getByRole("status")).toHaveTextContent("/dashboard?tab=potm&award=2026-11");
    });

    it("keeps an anchor in the page", () => {
        visit("/rankings?board=month#rk-leaderboard");
        expect(screen.getByRole("status")).toHaveTextContent("/dashboard?board=month#rk-leaderboard");
    });

    it("goes to the new address alone when there is nothing to keep", () => {
        visit("/rankings");
        expect(screen.getByRole("status")).toHaveTextContent(/^\/dashboard$/);
    });
});
