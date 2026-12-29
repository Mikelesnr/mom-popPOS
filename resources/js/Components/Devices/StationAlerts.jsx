import React, { useEffect, useState } from "react";
import { AlertTriangle, X } from "lucide-react";

/**
 * Non-blocking, dismissible toast notifications for managers when a kitchen or
 * bar station goes offline. If a station recovers and drops again later, the
 * alert reappears automatically.
 */
export default function StationAlerts({ missing = [] }) {
    const [dismissed, setDismissed] = useState({});

    // Re-arm notifications automatically once a previously missing station reconnects.
    useEffect(() => {
        const activeKeys = new Set(missing.map((m) => `${m.kind}-${m.id}`));
        setDismissed((prev) => {
            let changed = false;
            const next = {};
            for (const key of Object.keys(prev)) {
                if (activeKeys.has(key)) {
                    next[key] = prev[key];
                } else {
                    changed = true;
                }
            }
            return changed ? next : prev;
        });
    }, [missing]);

    const visible = missing.filter((m) => !dismissed[`${m.kind}-${m.id}`]);
    if (!visible.length) return null;

    const dismiss = (key) => setDismissed((prev) => ({ ...prev, [key]: true }));

    return (
        <div className="pointer-events-none fixed bottom-16 right-3 z-30 flex max-w-xs flex-col items-end gap-2 sm:max-w-sm print:hidden">
            {visible.map((m) => {
                const key = `${m.kind}-${m.id}`;
                return (
                    <div
                        key={key}
                        role="alert"
                        className="pointer-events-auto flex items-start gap-2.5 rounded-xl border border-amber-600/30 bg-amber-500 px-3.5 py-2.5 text-xs font-semibold text-slate-950 shadow-lg sm:text-sm"
                    >
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                            {m.name} ({m.kind.toLowerCase()}) is offline. {m.kind} tickets will
                            not print until it is back.
                        </span>
                        <button
                            type="button"
                            onClick={() => dismiss(key)}
                            aria-label={`Dismiss ${m.name} notification`}
                            title="Close notification"
                            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-slate-900/80 hover:bg-black/10 hover:text-slate-950"
                        >
                            <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                    </div>
                );
            })}
        </div>
    );
}
