import React, { useEffect, useRef, useState } from "react";

const load = () => import("@zxing/browser");
export const preloadCameraScanner = () => {
    if (navigator.mediaDevices) load().catch(() => {});
};

/** Full screen camera reader. Stays open so several items can be scanned. */
export default function CameraScanner({ onScan, onClose }) {
    const video = useRef(null);
    const handler = useRef(onScan);
    handler.current = onScan;
    const [error, setError] = useState("");

    useEffect(() => {
        let controls;
        let closed = false;
        let last = { code: null, time: 0 };

        load()
            .then(({ BrowserMultiFormatReader }) =>
                new BrowserMultiFormatReader().decodeFromConstraints(
                    { video: { facingMode: "environment" } },
                    video.current,
                    (result) => {
                        if (!result || closed) return;
                        const code = result.getText();
                        const now = Date.now();
                        // The same item must leave the view before it counts again.
                        const repeat = code === last.code && now - last.time < 1500;
                        last = { code, time: now };
                        if (!repeat) handler.current(code);
                    },
                ),
            )
            .then((c) => (closed ? c.stop() : (controls = c)))
            .catch(() => setError("Could not start the camera. Check that camera access is allowed."));

        return () => {
            closed = true;
            controls?.stop();
        };
    }, []);

    return (
        <div className="fixed inset-0 z-[90] flex flex-col items-center justify-center gap-4 bg-black p-4">
            <video ref={video} muted playsInline className="max-h-[70dvh] w-full max-w-md rounded-xl" />
            <p className="text-center text-sm text-white">{error || "Point the camera at a barcode"}</p>
            <button
                type="button"
                onClick={onClose}
                className="min-h-[48px] w-full max-w-md rounded-xl bg-white font-bold text-slate-900"
            >
                Done
            </button>
        </div>
    );
}
