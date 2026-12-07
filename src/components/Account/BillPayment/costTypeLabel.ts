/**
 * "Field rent" for "FIELD_RENT". The server stores cost type names upper-cased with underscores so
 * they stay unique however they were typed; this is how they read in a sentence or a row.
 */
export const costTypeLabel = (name: string): string => {
    const words = name.trim().replace(/[_\s]+/g, " ").toLowerCase();
    return words ? words[0].toUpperCase() + words.slice(1) : "—";
};
