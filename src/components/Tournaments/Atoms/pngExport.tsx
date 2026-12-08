import React, { useEffect, useMemo, useRef, useState } from "react";
import { Button, Modal, Spin, message } from "antd";
import { CopyOutlined, DownloadOutlined, ReloadOutlined, ShareAltOutlined } from "@ant-design/icons";

/*
 * What the club's shareable images have in common (the team sheet, the match schedule): a card laid
 * out off-screen, captured with html2canvas, and shown in a dialog as the PNG itself, so what you see
 * is exactly what gets downloaded, copied or shared.
 */

export const CLUB_NAME = "BJIT Royal Football Club";

/** A title as a file name: letters, digits, dots and dashes. */
export const fileSafe = (title: string, fallback = "tournament") =>
    title.trim().replace(/[^\w.-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || fallback;

export const blobToDataUrl = (blob: Blob) =>
    new Promise<string | undefined>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : undefined);
        reader.readAsDataURL(blob);
    });

export const nextPaint = () =>
    new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

/**
 * The card as a PNG. It waits off-screen in a host element; in html2canvas's clone the host moves
 * into view to be drawn.
 */
export const captureCard = async (node: HTMLElement, failure: string): Promise<Blob> => {
    const { default: html2canvas } = await import("html2canvas");
    const canvas = await html2canvas(node, {
        backgroundColor: "#0E1830",
        // 2x keeps names crisp after chat apps recompress the image.
        scale: 2,
        useCORS: true,
        logging: false,
        scrollX: 0,
        scrollY: 0,
        windowWidth: node.offsetWidth,
        windowHeight: node.offsetHeight,
        onclone: (_doc, cloned) => {
            const host = cloned.parentElement;
            if (host) host.style.left = "0px";
        },
    });
    const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!png) throw new Error(failure);
    return png;
};

interface PngPreviewModalProps {
    open: boolean;
    onClose: () => void;
    /** What the image is, e.g. "Spring Cup team sheet": names the dialog and a shared file. */
    title: string;
    fileName: string;
    /** Shown while the image is drawn, e.g. "Drawing the team sheet…". */
    drawingText: string;
    /** When drawing fails without saying why. */
    failureText: string;
    /** A line under the finished image. */
    hint?: React.ReactNode;
    /** Draws a fresh image from the data as it is now. */
    draw: () => Promise<Blob>;
}

/** The finished PNG, with Download, and Copy and Share where the browser offers them. */
export const PngPreviewModal: React.FC<PngPreviewModalProps> = ({
    open,
    onClose,
    title,
    fileName,
    drawingText,
    failureText,
    hint,
    draw,
}) => {
    const [blob, setBlob] = useState<Blob | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string>();
    const [error, setError] = useState<string>();
    const [attempt, setAttempt] = useState(0);

    // Through a ref so the image is drawn on open (or retry) only: a refetch while the dialog is up
    // must not swap the image under the person sharing it.
    const drawRef = useRef(draw);
    drawRef.current = draw;

    useEffect(() => {
        setBlob(null);
        setError(undefined);
        if (!open) return;
        let cancelled = false;
        drawRef
            .current()
            .then((png) => {
                if (!cancelled) setBlob(png);
            })
            .catch((e: Error) => {
                if (!cancelled) setError(e.message || failureText);
            });
        return () => {
            cancelled = true;
        };
        // failureText is fixed per dialog.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, attempt]);

    useEffect(() => {
        setPreviewUrl(undefined);
        if (!blob) return;
        let cancelled = false;
        // A data URL rather than an object URL: there is nothing to revoke, so the dialog's closing
        // animation never asks for an image that has already been freed.
        blobToDataUrl(blob).then((url) => {
            if (!cancelled) setPreviewUrl(url);
        });
        return () => {
            cancelled = true;
        };
    }, [blob]);

    const shareFile = useMemo(
        () => (blob ? new File([blob], fileName, { type: "image/png" }) : null),
        [blob, fileName]
    );
    const canShare =
        !!shareFile && typeof navigator.canShare === "function" && navigator.canShare({ files: [shareFile] });
    const canCopy = typeof ClipboardItem !== "undefined" && typeof navigator.clipboard?.write === "function";

    const handleDownload = async () => {
        if (!blob) return;
        const fileSaver = await import("file-saver");
        fileSaver.saveAs(blob, fileName);
    };

    const handleCopy = async () => {
        if (!blob) return;
        try {
            await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
            message.success("Copied. Paste it straight into the group chat.");
        } catch {
            message.error("This browser would not copy the image. Download it instead.");
        }
    };

    const handleShare = async () => {
        if (!shareFile) return;
        try {
            await navigator.share({ files: [shareFile], title });
        } catch (e: any) {
            if (e?.name !== "AbortError") message.error("Sharing failed. Download the image instead.");
        }
    };

    return (
        <Modal
            open={open}
            onCancel={onClose}
            aria-label={title}
            width={640}
            centered
            footer={[
                canCopy && (
                    <Button key="copy" icon={<CopyOutlined />} disabled={!blob} onClick={handleCopy}>
                        Copy image
                    </Button>
                ),
                canShare && (
                    <Button key="share" icon={<ShareAltOutlined />} onClick={handleShare}>
                        Share
                    </Button>
                ),
                <Button key="download" type="primary" icon={<DownloadOutlined />} disabled={!blob} onClick={handleDownload}>
                    Download PNG
                </Button>,
            ]}
        >
            <div className="tsheet-preview">
                {previewUrl ? (
                    <img src={previewUrl} alt={title} />
                ) : error ? (
                    <div className="tsheet-preview__wait">
                        <span>{error}</span>
                        <Button icon={<ReloadOutlined />} onClick={() => setAttempt((n) => n + 1)}>
                            Try again
                        </Button>
                    </div>
                ) : (
                    <div className="tsheet-preview__wait">
                        <Spin />
                        <span>{drawingText}</span>
                    </div>
                )}
            </div>
            {previewUrl && hint && <div className="tsheet-preview__hint">{hint}</div>}
        </Modal>
    );
};
