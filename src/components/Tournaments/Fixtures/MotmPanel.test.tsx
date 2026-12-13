import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { IMatchPlayerPoints, IMatchPoints, IPointBreakdownLine } from "../../../state/features/points/pointsTypes";
import MotmPanel from "./MotmPanel";

const mockPoints = jest.fn();
const mockSelect = jest.fn();
const mockShare = jest.fn();
const mockReset = jest.fn();
const mutation = (fn: jest.Mock) => () => [fn, { isLoading: false }];
jest.mock("../../../state/features/points/pointsSlice", () => ({
    useGetMatchPointsQuery: () => mockPoints(),
    useSelectMotmMutation: () => mutation(mockSelect)(),
    useShareMotmMutation: () => mutation(mockShare)(),
    useResetMotmMutation: () => mutation(mockReset)(),
    useRecalculateMatchPointsMutation: () => [jest.fn(), { isLoading: false }],
    useGetPointsAuditQuery: () => ({ data: [], isLoading: false }),
}));
jest.mock("../../../hooks/usePlayerPhotos", () => () => ({}));

const line = (key: string, label: string, count: number, unitPoints: number, countsForMotm = true): IPointBreakdownLine => ({
    key,
    label,
    unitPoints,
    countsForMotm,
    count,
    points: count * unitPoints,
    note: null,
});

const player = (playerId: number, playerName: string, extra: Partial<IMatchPlayerPoints> = {}): IMatchPlayerPoints => ({
    playerId,
    playerName,
    teamId: playerId < 20 ? 1 : 2,
    teamName: playerId < 20 ? "Royal Blue" : "Royal Gold",
    goals: 1,
    assists: 0,
    hatTricks: 0,
    penaltySaves: 0,
    yellowCards: 0,
    redCards: 0,
    ownGoals: 0,
    won: false,
    drew: true,
    cleanSheet: false,
    motm: false,
    motmPoints: 2,
    totalPoints: 4,
    motmRank: 1,
    tied: true,
    breakdown: [line("PARTICIPATION", "Played", 1, 1, false), line("DRAW", "Draw", 1, 1, false), line("GOAL", "Goals", 1, 2)],
    ...extra,
});

const ANN = player(11, "Ann Rahman");
const CAL = player(21, "Cal Hossain");
const BEN = player(12, "Ben Karim", { goals: 0, motmPoints: 0, totalPoints: 2, motmRank: 3, tied: false, breakdown: [] });

/** A 1–1 draw that leaves Ann and Cal level on every rule, waiting for whoever runs the match. */
const TIE: IMatchPoints = {
    matchId: 31,
    matchStatus: "COMPLETED",
    provisional: false,
    status: "TIE_PENDING",
    decidedBy: null,
    explanation: "2 players are level on every rule; the scorer picks the Man of the Match.",
    motm: null,
    winners: [],
    autoWinnerId: null,
    tiedPlayerIds: [11, 21],
    manual: null,
    players: [ANN, CAL, BEN],
};

/** The same match once the award is shared between them: each is a Man of the Match, with the bonus. */
const withBonus = (p: IMatchPlayerPoints): IMatchPlayerPoints => ({
    ...p,
    motm: true,
    totalPoints: p.totalPoints + 2,
    breakdown: [...p.breakdown, line("MOTM", "Man of the Match", 1, 2, false)],
});
const SHARED: IMatchPoints = {
    ...TIE,
    status: "ADMIN_SHARED",
    decidedBy: "ADMIN",
    explanation: "2 players were level on every rule; Rafid shared the award between them.",
    winners: [withBonus(ANN), withBonus(CAL)],
    manual: { playerId: null, playerName: null, kind: "SHARE", note: "Both ran the game", byId: 1, byName: "Rafid", at: null },
    players: [withBonus(ANN), withBonus(CAL), BEN],
};

const serve = (points: IMatchPoints) => mockPoints.mockReturnValue({ data: points, isLoading: false, refetch: jest.fn() });

const renderPanel = (canConduct: boolean) =>
    render(
        <MemoryRouter>
            <MotmPanel matchId={31} eventsKey="k" canConduct={canConduct} />
        </MemoryRouter>,
    );

const panel = () => screen.getByRole("region", { name: "Man of the Match" });

beforeEach(() => {
    [mockPoints, mockSelect, mockShare, mockReset].forEach((m) => m.mockReset());
    mockShare.mockReturnValue({ unwrap: () => Promise.resolve(SHARED) });
    mockSelect.mockReturnValue({ unwrap: () => Promise.resolve(TIE) });
});

describe("MotmPanel", () => {
    it("shows a shared award as every player sharing it, each with the bonus", () => {
        serve(SHARED);
        renderPanel(false);

        expect(within(panel()).getByText("Shared by scorer")).toBeInTheDocument();
        expect(within(panel()).getByText("Shared Man of the Match · +2 bonus each")).toBeInTheDocument();
        expect(within(panel()).getByRole("heading", { name: "Ann Rahman & Cal Hossain" })).toBeInTheDocument();
        expect(panel()).toHaveTextContent("Level on every rule · 2 individual pts each");
        expect(panel()).toHaveTextContent('Shared by Rafid. "Both ran the game"');
        // No single winner's working-out: there is no single winner.
        expect(screen.queryByLabelText("How the Man of the Match was worked out")).toBeNull();
    });

    it("leaves the pick to whoever runs matches", () => {
        serve(TIE);
        renderPanel(false);

        expect(within(panel()).getByText("Waiting for the scorer")).toBeInTheDocument();
        expect(within(panel()).queryByRole("button", { name: /^Pick|^Share/ })).toBeNull();
    });

    it("offers whoever runs matches each level player, or a share between them all", () => {
        serve(TIE);
        renderPanel(true);

        expect(within(panel()).getByText("Decision needed")).toBeInTheDocument();
        expect(within(panel()).getByRole("button", { name: "Pick Ann Rahman" })).toBeInTheDocument();
        expect(within(panel()).getByRole("button", { name: "Pick Cal Hossain" })).toBeInTheDocument();
        // Ben is not level, so is not offered.
        expect(within(panel()).queryByRole("button", { name: "Pick Ben Karim" })).toBeNull();
        expect(within(panel()).getByRole("button", { name: "Share between all 2" })).toBeInTheDocument();
    });

    it("shares the award between the level players, with the note given", async () => {
        serve(TIE);
        renderPanel(true);

        fireEvent.click(within(panel()).getByRole("button", { name: "Share between all 2" }));
        const dialog = await screen.findByRole("dialog", { name: "Share the Man of the Match" });
        expect(dialog).toHaveTextContent("Ann Rahman & Cal Hossain are level on every rule.");
        fireEvent.change(within(dialog).getByPlaceholderText("Note (optional)"), { target: { value: "  Both ran the game " } });
        await act(async () => {
            fireEvent.click(within(dialog).getByRole("button", { name: "Share between 2" }));
        });

        expect(mockShare).toHaveBeenCalledWith({ matchId: 31, note: "Both ran the game" });
        await waitFor(() => expect(screen.queryByRole("dialog", { name: "Share the Man of the Match" })).toBeNull());
    });

    it("moves from picking one to sharing between them all", async () => {
        serve(TIE);
        renderPanel(true);

        fireEvent.click(within(panel()).getByRole("button", { name: "Pick Ann Rahman" }));
        const choose = await screen.findByRole("dialog", { name: "Choose the Man of the Match" });
        expect(choose).toHaveTextContent("The rules leave 2 players level. Picking one of them settles the tie");
        fireEvent.click(within(choose).getByRole("button", { name: "share the award between all 2" }));

        expect(await screen.findByRole("dialog", { name: "Share the Man of the Match" })).toBeInTheDocument();
        expect(screen.queryByRole("dialog", { name: "Choose the Man of the Match" })).toBeNull();
    });

    it("picks one level player, without asking why", async () => {
        serve(TIE);
        renderPanel(true);

        fireEvent.click(within(panel()).getByRole("button", { name: "Pick Cal Hossain" }));
        const choose = await screen.findByRole("dialog", { name: "Choose the Man of the Match" });
        await act(async () => {
            fireEvent.click(within(choose).getByRole("button", { name: "Save" }));
        });

        expect(mockSelect).toHaveBeenCalledWith({ matchId: 31, playerId: 21, note: undefined });
        expect(mockShare).not.toHaveBeenCalled();
    });

    it("lets whoever runs matches undo a share, back to the rules", () => {
        serve(SHARED);
        renderPanel(true);

        expect(within(panel()).getByRole("button", { name: "Change" })).toBeInTheDocument();
        expect(within(panel()).getByRole("button", { name: /Rules/ })).toBeInTheDocument();
        // Once shared there is nothing left to pick.
        expect(within(panel()).queryByRole("button", { name: /^Pick|^Share between/ })).toBeNull();
    });
});
