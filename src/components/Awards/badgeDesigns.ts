/**
 * How each badge looks. A badge is drawn from its design: the two lines on its ribbon, the emblem
 * in its medallion, the ribbon's colour, and the metal of its laurel by tier. Adding a badge type
 * on the server needs one entry here to give it its own look; until then it renders as a plain
 * medal with its own name, so a newer server never breaks an older page.
 */

export type BadgeEmblemKind = "trophy" | "sun" | "calendar" | "crown" | "medal";
export type BadgeRibbon = "onyx" | "amber" | "royal" | "crimson" | "slate";

export interface BadgeDesign {
    /** The small line on the ribbon: "Man of the". May be empty. */
    kicker: string;
    /** The big line: "Match". */
    word: string;
    emblem: BadgeEmblemKind;
    ribbon: BadgeRibbon;
    /** The laurel's metal for a tier: 0 gold, 1 silver, 2 bronze (see Laurel's METALS). */
    metal: (tier: number | null | undefined) => number;
}

const GOLD = () => 0;

/** A podium place in its own metal: 1st gold, 2nd silver, 3rd bronze. */
const PLACE_METAL = (tier: number | null | undefined) => (tier && tier >= 1 && tier <= 3 ? tier - 1 : 0);

export const BADGE_DESIGNS: Record<string, BadgeDesign> = {
    MAN_OF_THE_MATCH: { kicker: "Man of the", word: "Match", emblem: "trophy", ribbon: "onyx", metal: GOLD },
    PLAYER_OF_THE_DAY: { kicker: "Player of the", word: "Day", emblem: "sun", ribbon: "amber", metal: GOLD },
    PLAYER_OF_THE_WEEK: { kicker: "Player of the", word: "Week", emblem: "calendar", ribbon: "royal", metal: GOLD },
    PLAYER_OF_THE_MONTH: { kicker: "Player of the", word: "Month", emblem: "crown", ribbon: "crimson", metal: PLACE_METAL },
};

/** A badge's design; one this page does not know yet gets a plain medal carrying its label. */
export const designFor = (type: string, label?: string | null): BadgeDesign => {
    const known = BADGE_DESIGNS[type];
    if (known) return known;
    const words = (label || type.replace(/_/g, " ").toLowerCase()).trim().split(/\s+/);
    const word = words.pop() ?? "";
    return { kicker: words.join(" "), word, emblem: "medal", ribbon: "slate", metal: GOLD };
};

/** The name to read out: "Player of the Month, 2nd place". */
export const badgeName = (label: string, tierLabel?: string | null) => (tierLabel ? `${label}, ${tierLabel}` : label);
