import { useEffect } from "react";
import toast from "react-hot-toast";
import {
    countUnsynced,
    syncOrdersToServer,
    syncTablesToServer,
} from "@/Utils/db";
import { withSyncLock } from "@/Utils/syncLock";
import { createBackgroundSync } from "@/Utils/backgroundSync";

const LAST_SYNC_KEY = "terminal_last_background_sync";
const ERROR_TOAST_EVERY_MS = 60 * 60 * 1000;

/**
 * Uploads finished sales every 30 minutes while a shop user has the app open,
 * if the device is online and something is waiting. Renders nothing. Mounted by
 * DeviceSyncProvider, so it only runs for staff who belong to a shop.
 */
export default function BackgroundSync() {
    useEffect(() => {
        let lastErrorToast = 0;

        const sync = createBackgroundSync({
            countUnsynced,
            syncOrders: syncOrdersToServer,
            syncTables: syncTablesToServer,
            withLock: withSyncLock,
            onResult: (r) => {
                if (r.ran) {
                    localStorage.setItem(LAST_SYNC_KEY, new Date().toISOString());
                    localStorage.setItem("terminal_last_sync", new Date().toISOString());
                    window.dispatchEvent(
                        new CustomEvent("terminal:background-synced", { detail: r.synced }),
                    );
                    return;
                }
                if (r.reason !== "failed") return;

                // Offline or the server not answering: say nothing, try again
                // in 30 minutes. Anything else (a refused shift, a server
                // error) is worth one quiet message an hour.
                if (r.error instanceof TypeError) return;
                console.warn("Background sync failed:", r.error);
                if (Date.now() - lastErrorToast > ERROR_TOAST_EVERY_MS) {
                    lastErrorToast = Date.now();
                    toast.error(
                        `Background sync could not finish: ${r.error?.message || "unknown error"}`,
                    );
                }
            },
        });

        sync.start();
        return () => sync.stop();
    }, []);

    return null;
}
