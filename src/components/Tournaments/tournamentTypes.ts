// types.ts or types.d.ts

// Player Type
export interface Player {
    id?: number;
    playerId: number;
    playerName: string;
    /** This match only: GOALKEEPER for the team's keeper, otherwise UNASSIGNED. */
    playingPosition?: string;
    /** The position on the player's own profile, e.g. STRIKER. */
    preferredPosition?: string;
    teamId?: number;
    isCaptain?: boolean;
    teamPlayerRole?: string;
    jerseyNumber?: number;
    /** As the API sends it: usually a relative /files/... path. */
    photoUrl?: string;
}

// Team Type
export interface Team {
    teamId: number;
    teamName: string;
    logoKey?: string;
    logoUrl?: string;
    players: Player[];
}

// DropResult Type (from react-beautiful-dnd)
export interface DropResult {
    draggableId: string;
    type: string;
    source: DraggableLocation;
    reason: "DROP" | "CANCEL";
    destination?: DraggableLocation;
    combine?: {
        draggableId: string;
        droppableId: string;
    };
    mode: "FLUID" | "SNAP";
}

export interface DraggableLocation {
    droppableId: string;
    index: number;
}
