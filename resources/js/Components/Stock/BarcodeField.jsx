import React, { useState } from "react";
import { ScanLine } from "lucide-react";
import CameraScanner from "@/Components/Shared/CameraScanner";

/** Optional barcode input: type it, use a connected scanner, or the camera. */
export default function BarcodeField({ value, onChange, error }) {
    const [camera, setCamera] = useState(false);

    return (
        <div>
            <div className="flex gap-2">
                <input
                    value={value}
                    onChange={(e) => onChange(e.target.value)}
                    // Scanners end with Enter, which must not submit the form.
                    onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
                    placeholder="Barcode (optional)"
                    aria-label="Barcode (optional)"
                    maxLength={64}
                    className="w-full rounded-lg border border-gray-300 px-4 py-2 text-gray-900"
                />
                <button
                    type="button"
                    onClick={() => setCamera(true)}
                    aria-label="Scan barcode with camera"
                    className="rounded-lg border border-gray-300 px-3 text-blue-600"
                >
                    <ScanLine className="h-5 w-5" aria-hidden="true" />
                </button>
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            {camera && (
                <CameraScanner
                    onScan={(code) => {
                        onChange(code);
                        setCamera(false);
                    }}
                    onClose={() => setCamera(false)}
                />
            )}
        </div>
    );
}
