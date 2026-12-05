import { Popconfirm, message } from "antd";
import {
    ArrowDownOutlined,
    ArrowUpOutlined,
    CheckOutlined,
    CloseOutlined,
    ClockCircleOutlined,
    LoadingOutlined,
} from "@ant-design/icons";
import dayjs from "dayjs";
import {
    useGetPendingCashTransfersQuery,
    useAcceptCashTransferMutation,
    useRejectCashTransferMutation,
    useCancelCashTransferMutation,
} from "../../../state/features/account/cashTransferSlice";
import { PendingCashTransfer } from "../../../interfaces/ICashTransfer";
import { fmtMoney } from "../../../utils/acFormat";
import { notifyRequestError } from "../../../utils/errorNotification";
// Styles: MyCashInHand.css, loaded by the page this sits on.

const when = (transfer: PendingCashTransfer) =>
    transfer.date ? dayjs(transfer.date).format("DD MMM YYYY") : "—";

/** The account, and the date it changed hands. The person is named on the line above. */
const meta = (account: string, transfer: PendingCashTransfer) => `${account} · ${when(transfer)}`;

const Money = ({ value }: { value: number }) => (
    <>
        <span className="mc-cur">৳</span>
        {fmtMoney(value)}
    </>
);

/**
 * The handovers waiting on the signed-in custodian: money offered to them, which they accept or
 * turn down, and money they have offered, which stays theirs until the other side accepts.
 *
 * <p>Renders nothing when there is nothing pending, so it stays out of the way for the common case.
 */
function PendingHandovers() {
    const { data } = useGetPendingCashTransfersQuery();
    const [acceptTransfer, { isLoading: isAccepting }] = useAcceptCashTransferMutation();
    const [rejectTransfer, { isLoading: isRejecting }] = useRejectCashTransferMutation();
    const [cancelTransfer, { isLoading: isCancelling }] = useCancelCashTransferMutation();

    const incoming = data?.content?.incoming ?? [];
    const outgoing = data?.content?.outgoing ?? [];

    if (incoming.length === 0 && outgoing.length === 0) {
        return null;
    }

    const onAccept = async (transfer: PendingCashTransfer) => {
        try {
            await acceptTransfer(transfer.id).unwrap();
            message.success(`Accepted ${fmtMoney(transfer.amount)} into your cash in hand`);
        } catch (err) {
            notifyRequestError(err, "Could not accept the handover");
        }
    };

    const onReject = async (transfer: PendingCashTransfer) => {
        try {
            await rejectTransfer({ id: transfer.id }).unwrap();
            message.success("Handover turned down");
        } catch (err) {
            notifyRequestError(err, "Could not reject the handover");
        }
    };

    const onCancel = async (transfer: PendingCashTransfer) => {
        try {
            await cancelTransfer(transfer.id).unwrap();
            message.success("Handover cancelled");
        } catch (err) {
            notifyRequestError(err, "Could not cancel the handover");
        }
    };

    const busy = isAccepting || isRejecting || isCancelling;

    return (
        // Side by side when both kinds are waiting and there is room; stacked otherwise.
        <div className="mc-pending-grid">
            {incoming.length > 0 && (
                <section className="mc-panel mc-pending mc-pending--in">
                    <header className="mc-panel__head">
                        <div>
                            <div className="mc-kicker">
                                <ArrowDownOutlined /> Waiting for you to accept
                            </div>
                            <div className="mc-sub">Nothing is added to your cash in hand until you accept it.</div>
                        </div>
                        <span className="mc-count">{incoming.length}</span>
                    </header>
                    <ul className="mc-transfers">
                        {incoming.map((transfer) => (
                            <li key={transfer.id} className="mc-transfer">
                                <span className="mc-transfer__icon" aria-hidden>
                                    <ArrowDownOutlined />
                                </span>
                                <div className="mc-transfer__main">
                                    <div className="mc-transfer__line">
                                        <span className="mc-transfer__amount">
                                            <Money value={transfer.amount} />
                                        </span>
                                        <span className="mc-transfer__party">
                                            from <b>{transfer.fromHolderName ?? transfer.fromAccountName}</b>
                                        </span>
                                    </div>
                                    <div className="mc-transfer__meta">{meta(transfer.fromAccountName, transfer)}</div>
                                    {transfer.note && <div className="mc-transfer__note">{transfer.note}</div>}
                                </div>
                                <div className="mc-transfer__actions">
                                    <Popconfirm
                                        title="Accept this money?"
                                        description={`${fmtMoney(transfer.amount)} will be added to your cash in hand.`}
                                        okText="Accept"
                                        onConfirm={() => onAccept(transfer)}
                                    >
                                        <button type="button" className="mc-btn mc-btn--gold" disabled={busy}>
                                            {isAccepting ? <LoadingOutlined /> : <CheckOutlined />} Accept
                                        </button>
                                    </Popconfirm>
                                    <Popconfirm
                                        title="Turn this down?"
                                        description="Use this if the money never reached you."
                                        okText="Reject"
                                        okButtonProps={{ danger: true }}
                                        onConfirm={() => onReject(transfer)}
                                    >
                                        <button type="button" className="mc-btn mc-btn--danger" disabled={busy}>
                                            {isRejecting ? <LoadingOutlined /> : <CloseOutlined />} Reject
                                        </button>
                                    </Popconfirm>
                                </div>
                            </li>
                        ))}
                    </ul>
                </section>
            )}

            {outgoing.length > 0 && (
                <section className="mc-panel mc-pending mc-pending--out">
                    <header className="mc-panel__head">
                        <div>
                            <div className="mc-kicker">
                                <ArrowUpOutlined /> Waiting to be accepted
                            </div>
                            <div className="mc-sub">
                                Still counted as your cash in hand until the other person accepts it.
                            </div>
                        </div>
                        <span className="mc-count">{outgoing.length}</span>
                    </header>
                    <ul className="mc-transfers">
                        {outgoing.map((transfer) => (
                            <li key={transfer.id} className="mc-transfer">
                                <span className="mc-transfer__icon" aria-hidden>
                                    <ArrowUpOutlined />
                                </span>
                                <div className="mc-transfer__main">
                                    <div className="mc-transfer__line">
                                        <span className="mc-transfer__amount">
                                            <Money value={transfer.amount} />
                                        </span>
                                        <span className="mc-transfer__party">
                                            to <b>{transfer.toHolderName ?? transfer.toAccountName}</b>
                                        </span>
                                        <span className="mc-pill">
                                            <ClockCircleOutlined /> Pending
                                        </span>
                                    </div>
                                    <div className="mc-transfer__meta">{meta(transfer.toAccountName, transfer)}</div>
                                    {transfer.note && <div className="mc-transfer__note">{transfer.note}</div>}
                                </div>
                                <div className="mc-transfer__actions">
                                    <Popconfirm
                                        title="Cancel this handover?"
                                        okText="Cancel it"
                                        okButtonProps={{ danger: true }}
                                        onConfirm={() => onCancel(transfer)}
                                    >
                                        <button type="button" className="mc-btn mc-btn--ghost" disabled={busy}>
                                            {isCancelling ? <LoadingOutlined /> : <CloseOutlined />} Cancel
                                        </button>
                                    </Popconfirm>
                                </div>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </div>
    );
}

export default PendingHandovers;
