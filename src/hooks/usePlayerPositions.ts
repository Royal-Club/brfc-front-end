import { useMemo } from "react";
import { useGetPlayersQuery } from "../state/features/player/playerSlice";

/**
 * Each player's position from their own profile, by player id. The squad and RSVP endpoints only
 * say who keeps goal in a given match, so a view that wants "Striker" or "Center Back" joins
 * against the player list, which usePlayerPhotos already loads.
 */
const usePlayerPositions = (): Record<number, string | undefined> => {
    const { data } = useGetPlayersQuery();

    return useMemo(() => {
        const map: Record<number, string | undefined> = {};
        data?.content?.forEach((player) => {
            if (player.playingPosition) map[player.id] = player.playingPosition;
        });
        return map;
    }, [data]);
};

export default usePlayerPositions;
