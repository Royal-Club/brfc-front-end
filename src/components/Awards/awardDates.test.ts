import { IBadgeEarning } from "../../state/features/points/pointsTypes";
import { dayHeading, dayLabel, earningWhen, weekLabel } from "./awardDates";

const earning = (earnedOn: string, period: string | null): IBadgeEarning => ({
    earnedOn,
    period,
    matchId: null,
    points: 10,
    shared: false,
    detail: "",
});

describe("award dates", () => {
    it("reads a match day as the club's calendar day, whatever the viewer's zone", () => {
        expect(dayLabel("2026-12-11")).toBe("Fri 11 Dec 2026");
        expect(dayLabel("2026-12-11", false)).toBe("Fri 11 Dec");
    });

    it("heads an award card with the club's calendar day, the weekday set off by a comma", () => {
        expect(dayHeading("2026-12-09")).toBe("Wed, 9 Dec 2026");
        expect(dayHeading("2026-11-30")).toBe("Mon, 30 Nov 2026");
    });

    it("writes a week as compactly as its ends allow", () => {
        expect(weekLabel("2026-12-07", "2026-12-13")).toBe("7–13 Dec 2026");
        expect(weekLabel("2026-11-30", "2026-12-06")).toBe("30 Nov – 6 Dec 2026");
        expect(weekLabel("2026-12-28", "2027-01-03")).toBe("28 Dec 2026 – 3 Jan 2027");
    });

    it("says when a badge was earned in the award's own terms", () => {
        expect(earningWhen("PLAYER_OF_THE_MONTH", earning("2026-11-30", "2026-11"))).toBe("November 2026");
        expect(earningWhen("PLAYER_OF_THE_WEEK", earning("2026-12-13", "2026-12-07"))).toBe("7–13 Dec 2026");
        expect(earningWhen("PLAYER_OF_THE_DAY", earning("2026-12-11", "2026-12-11"))).toBe("Fri 11 Dec 2026");
        expect(earningWhen("MAN_OF_THE_MATCH", earning("2026-12-11", null))).toBe("Fri 11 Dec 2026");
    });
});
