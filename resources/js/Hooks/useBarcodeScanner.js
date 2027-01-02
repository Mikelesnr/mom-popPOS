import { useEffect, useRef } from "react";
import { createScanReader } from "@/Utils/barcode";

/** Calls onScan(code) when a connected barcode scanner reads something. */
export default function useBarcodeScanner(onScan, enabled = true) {
    const handler = useRef(onScan);
    handler.current = onScan;

    useEffect(() => {
        if (!enabled) return;
        const read = createScanReader();
        const onKeyDown = (e) => {
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            // Leave typing in form fields alone.
            if (e.target?.closest?.("input, textarea, select")) return;
            const code = read(e.key, e.timeStamp);
            if (!code) return;
            // Otherwise Enter would also "click" whichever button has focus.
            e.preventDefault();
            e.stopPropagation();
            handler.current(code);
        };
        window.addEventListener("keydown", onKeyDown, true);
        return () => window.removeEventListener("keydown", onKeyDown, true);
    }, [enabled]);
}
