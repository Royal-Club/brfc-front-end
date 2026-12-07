import { useEffect, useState } from "react";
import { Button, Input, Modal, message } from "antd";
import { CheckCircleFilled, CopyOutlined, ReloadOutlined } from "@ant-design/icons";
import IPlayer from "../../interfaces/IPlayer";
import PlayerAvatar from "../Util/PlayerAvatar";
import { toAbsolutePlayerPhotoUrl } from "../../utils/playerPhotoUtils";
import { useResetPlayerPasswordMutation } from "../../state/features/auth/authSlice";

interface ResetPasswordModalProps {
    player: IPlayer | null;
    /** The signed-in member is resetting their own password. */
    isSelf: boolean;
    onClose: () => void;
}

// No 0/O, 1/l/I: the password gets read out or retyped from a message.
const LOWER = "abcdefghijkmnpqrstuvwxyz";
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";

const pick = (alphabet: string, count: number) => {
    const values = crypto.getRandomValues(new Uint32Array(count));
    return Array.from(values, value => alphabet[value % alphabet.length]);
};

/** Twelve characters with every kind in it, shuffled. */
const generatePassword = () => {
    const chars = [...pick(UPPER, 3), ...pick(DIGITS, 3), ...pick(LOWER, 6)];
    const order = crypto.getRandomValues(new Uint32Array(chars.length));
    return chars
        .map((char, i) => ({ char, key: order[i] }))
        .sort((a, b) => a.key - b.key)
        .map(entry => entry.char)
        .join("");
};

/** The rule the old form enforced: eight or more characters, of at least two kinds. */
const checkPassword = (password: string) => {
    const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z\d]/].filter(kind => kind.test(password)).length;
    return { longEnough: password.length >= 8, mixed: kinds >= 2 };
};

const initials = (name?: string) =>
    (name ?? "")
        .split(" ")
        .map(part => part[0])
        .join("")
        .toUpperCase()
        .substring(0, 2);

/**
 * Sets a password for a member who can't sign in. The server marks it temporary, so they're asked
 * to choose their own at the next sign-in; that is why it is shown in full and offered to copy.
 */
export default function ResetPasswordModal({ player, isSelf, onClose }: ResetPasswordModalProps) {
    const [password, setPassword] = useState("");
    const [resetPlayerPassword, { isLoading }] = useResetPlayerPasswordMutation();
    const [messageApi, messageContext] = message.useMessage();

    // A fresh suggestion each time it opens, so the common case is Copy then Save.
    useEffect(() => {
        if (player) setPassword(generatePassword());
    }, [player]);

    const { longEnough, mixed } = checkPassword(password);
    const valid = longEnough && mixed;
    const firstName = player?.name?.split(" ")[0] ?? "them";

    const copy = async () => {
        try {
            await navigator.clipboard.writeText(password);
            messageApi.success("Password copied.");
        } catch {
            messageApi.warning("Couldn't reach the clipboard. Select the password and copy it.");
        }
    };

    const save = async () => {
        if (!player || !valid) return;
        try {
            await resetPlayerPassword({ email: player.email, newPassword: password }).unwrap();
            messageApi.success(
                isSelf ? "Your password is changed." : `Password set. Send it to ${firstName}.`
            );
            onClose();
        } catch {
            // The API layer already shows the server's message; leave the form open.
        }
    };

    return (
        <>
            {messageContext}
            <Modal
                open={player !== null}
                onCancel={onClose}
                width={460}
                maskClosable={false}
                destroyOnHidden
                className="pl-reset"
                title={
                    player && (
                        <div className="pl-modal-head">
                            <PlayerAvatar
                                src={toAbsolutePlayerPhotoUrl(player.photoUrl) || undefined}
                                name={player.name}
                                size={40}
                                className="pl-avatar"
                            >
                                {initials(player.name)}
                            </PlayerAvatar>
                            <div className="pl-modal-head__who">
                                <div className="pl-modal-head__title">Reset password</div>
                                <div className="pl-modal-head__sub">
                                    {player.name} · {player.email}
                                </div>
                            </div>
                        </div>
                    )
                }
                footer={
                    <div className="pl-reset__foot">
                        <Button onClick={onClose}>Cancel</Button>
                        <Button type="primary" loading={isLoading} disabled={!valid} onClick={save}>
                            Set password
                        </Button>
                    </div>
                }
            >
                <p className="pl-reset__intro">
                    {isSelf
                        ? "This becomes your password straight away."
                        : `Set a temporary password and send it to ${firstName}. They'll be asked to choose their own the next time they sign in.`}
                </p>

                <label className="pl-reset__label" htmlFor="pl-reset-password">
                    New password
                </label>
                <div className="pl-reset__field">
                    <Input
                        id="pl-reset-password"
                        className="pl-reset__input"
                        value={password}
                        onChange={event => setPassword(event.target.value)}
                        autoComplete="new-password"
                        spellCheck={false}
                        status={password && !valid ? "error" : undefined}
                    />
                    <Button icon={<CopyOutlined />} onClick={copy} disabled={!password} aria-label="Copy password">
                        Copy
                    </Button>
                    <Button
                        icon={<ReloadOutlined />}
                        onClick={() => setPassword(generatePassword())}
                        aria-label="Suggest another password"
                        title="Suggest another"
                    />
                </div>

                <ul className="pl-reset__rules">
                    <li className={longEnough ? "is-met" : undefined}>
                        <CheckCircleFilled /> At least 8 characters
                    </li>
                    <li className={mixed ? "is-met" : undefined}>
                        <CheckCircleFilled /> Two kinds of character: lowercase, uppercase, numbers or symbols
                    </li>
                </ul>
            </Modal>
        </>
    );
}
