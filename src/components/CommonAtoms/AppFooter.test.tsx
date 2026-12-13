import React from "react";
import { render, screen } from "@testing-library/react";
import AppFooter from "./AppFooter";

const renderFooter = (props: { isDarkMode: boolean }) => render(<AppFooter {...props} />);

describe("AppFooter", () => {
    it("has no links", () => {
        renderFooter({ isDarkMode: true });
        expect(screen.queryByRole("link")).toBeNull();
    });

    it("carries the club's name, this year's copyright and the app's version", () => {
        renderFooter({ isDarkMode: false });

        const footer = screen.getByRole("contentinfo");
        expect(footer).toHaveTextContent("BRFCRoyal Football Club");
        expect(footer).toHaveTextContent(`© ${new Date().getFullYear()} BJIT Royal Football Club. All rights reserved.`);
        expect(screen.getByTitle("App version")).toHaveTextContent(/^v\d+\.\d+\.\d+$/);
    });

    it("follows the theme", () => {
        const { unmount } = renderFooter({ isDarkMode: true });
        expect(screen.getByRole("contentinfo")).toHaveClass("brfc-foot--dark");
        unmount();
        renderFooter({ isDarkMode: false });
        expect(screen.getByRole("contentinfo")).toHaveClass("brfc-foot--light");
    });
});
