import React from "react";
import companyLogo from "../../assets/logo.png";
// Styles: theme/appFooter.css, loaded once in index.tsx.

const APP_VERSION = process.env.REACT_APP_VERSION || "0.1.0";

interface Props {
    isDarkMode: boolean;
}

/**
 * The foot of every page: on the right, the crest and the club's name with the copyright and the
 * app's version under them. A gold halfway line runs along its top edge with the centre circle under it,
 * over the pitch's mown stripes. Navy in the dark theme and cream in the light one, like the header.
 */
export default function AppFooter({ isDarkMode }: Props) {
    const year = new Date().getFullYear();

    return (
        <footer className={`brfc-foot ${isDarkMode ? "brfc-foot--dark" : "brfc-foot--light"}`}>
            <div className="brfc-foot__brand">
                <span className="brfc-foot__crest">
                    <img src={companyLogo} alt="" />
                </span>
                <span className="brfc-foot__wordmark">
                    <span className="brfc-foot__name">BRFC</span>
                    <span className="brfc-foot__tag">Royal Football Club</span>
                </span>
            </div>

            <div className="brfc-foot__legal">
                <span>&copy; {year} BJIT Royal Football Club. All rights reserved.</span>
                <span className="brfc-foot__version" title="App version">
                    v{APP_VERSION}
                </span>
            </div>
        </footer>
    );
}
