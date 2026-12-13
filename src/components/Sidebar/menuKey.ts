/** The dashboard: the rankings overview, which is also home. */
export const DASHBOARD = "/dashboard";

/**
 * Sections whose detail pages keep an entry of the menu highlighted, and that entry. A player's
 * points page sits under /rankings, the dashboard's old address.
 */
const SECTIONS: ReadonlyArray<readonly [root: string, key: string]> = [
    ["/resources", "/resources"],
    ["/tournaments", "/tournaments"],
    ["/rankings", DASHBOARD],
];

/** The menu entry to highlight on a page: its own, its section's, or the dashboard at home. */
export const menuKeyFor = (pathname: string): string => {
    if (pathname === "/" || pathname === "/rankings") return DASHBOARD;
    const section = SECTIONS.find(([root]) => pathname.startsWith(`${root}/`));
    return section ? section[1] : pathname;
};
