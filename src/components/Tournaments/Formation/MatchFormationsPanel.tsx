import React, { useCallback, useState } from "react";
import { Spin, message } from "antd";
import useIsMobile from "../../../hooks/useIsMobile";
import {
    useMatchFormationsQuery,
    useResetMatchTeamFormationMutation,
    useSaveMatchTeamFormationMutation,
    type ITeamFormationPayload,
} from "../../../state/features/tournaments/teamFormationSlice";
import { normalizeErrorMessage } from "../../../utils/normalizeErrorMessage";
import { teamInitials } from "../Fixtures/MatchScoreboard";
import FormationBoard from "./FormationBoard";

interface MatchFormationsPanelProps {
    matchId: number;
    /** Puts the home side first and labels each side; without it the server's order is kept. */
    homeTeamId?: number;
}

/**
 * Both sides' line-ups for one fixture. Each starts as a copy of that team's
 * default until its captain saves something match-specific.
 */
const MatchFormationsPanel: React.FC<MatchFormationsPanelProps> = ({ matchId, homeTeamId }) => {
    const isMobile = useIsMobile(992);
    // Re-read on open for the same reason as the team default panel: the squad
    // travels inside the line-up, so a cached one can be out of date.
    const { data, isLoading, isFetching } = useMatchFormationsQuery(
        { matchId },
        { refetchOnMountOrArgChange: true }
    );
    const [saveFormation, { isLoading: saving }] = useSaveMatchTeamFormationMutation();
    const [resetFormation, { isLoading: resetting }] = useResetMatchTeamFormationMutation();
    const [activeTeamId, setActiveTeamId] = useState<number | null>(null);

    const formations = [...(data?.content || [])].sort(
        (a, b) => Number(b.teamId === homeTeamId) - Number(a.teamId === homeTeamId)
    );

    const handleSave = useCallback(
        async (teamId: number, payload: ITeamFormationPayload) => {
            try {
                await saveFormation({ matchId, teamId, body: payload }).unwrap();
                message.success("Line-up saved");
            } catch (error: any) {
                message.error(
                    normalizeErrorMessage(error?.data || error, "Could not save the line-up")
                );
            }
        },
        [matchId, saveFormation]
    );

    const handleReset = useCallback(
        async (teamId: number) => {
            try {
                await resetFormation({ matchId, teamId }).unwrap();
                message.success("Back to the team's default line-up");
            } catch (error: any) {
                message.error(
                    normalizeErrorMessage(error?.data || error, "Could not reset the line-up")
                );
            }
        },
        [matchId, resetFormation]
    );

    if (isLoading) {
        return (
            <section className="mx-panel">
                <div className="mx-empty"><Spin /></div>
            </section>
        );
    }

    if (formations.length === 0) {
        return (
            <section className="mx-panel">
                <div className="mx-empty">
                    <b>No line-ups yet</b>
                    <span>Each side's line-up shows here once its team is set for this match.</span>
                </div>
            </section>
        );
    }

    // Two pitches side by side have room on a desktop; phones get a team switch.
    const activeId = formations.some((formation) => formation.teamId === activeTeamId)
        ? (activeTeamId as number)
        : formations[0].teamId;
    const visible = isMobile
        ? formations.filter((formation) => formation.teamId === activeId)
        : formations;
    const sideOf = (teamId: number) =>
        homeTeamId == null ? null : teamId === homeTeamId ? "Home" : "Away";

    return (
        <Spin spinning={isFetching && !isLoading}>
            {isMobile && formations.length > 1 && (
                <div className="mx-teamswitch" role="tablist" aria-label="Team">
                    {formations.map((formation) => (
                        <button
                            key={formation.teamId}
                            type="button"
                            role="tab"
                            aria-selected={formation.teamId === activeId}
                            className={`mx-teamswitch__btn${formation.teamId === activeId ? " is-on" : ""}`}
                            onClick={() => setActiveTeamId(formation.teamId)}
                        >
                            <i className="mx-crest mx-crest--xs">{teamInitials(formation.teamName)}</i>
                            <span>{formation.teamName}</span>
                        </button>
                    ))}
                </div>
            )}

            <div className={`mx-lineups${visible.length === 1 ? " is-single" : ""}`}>
                {visible.map((formation) => (
                    <section key={formation.teamId} className="mx-panel mx-lineup" aria-label={`${formation.teamName} line-up`}>
                        <div className="mx-panel__head">
                            <h3 className="mx-panel__title">
                                <i className="mx-crest mx-crest--sm">{teamInitials(formation.teamName)}</i>
                                {formation.teamName}
                            </h3>
                            <span className="mx-panel__aside">
                                {[sideOf(formation.teamId), formation.presetName].filter(Boolean).join(" · ")}
                            </span>
                        </div>
                        <div className="mx-lineup__body">
                            <FormationBoard
                                formation={formation}
                                saving={saving}
                                resetting={resetting}
                                onSave={(payload) => handleSave(formation.teamId, payload)}
                                onResetToDefault={() => handleReset(formation.teamId)}
                            />
                        </div>
                    </section>
                ))}
            </div>
        </Spin>
    );
};

export default MatchFormationsPanel;
