// Utils/backgroundSync.js
//
// Uploads finished sales in the background, so a shop that forgets to press
// Sync still ends the day with its data on the server.
//
// Every 30 minutes (a little random, so devices in one shop do not all upload at
// the same second) it checks two things: is the device online, and is anything
// waiting to be uploaded? Only if both are true does it run the same upload as
// the Sync button: orders first, then tables. Nothing else changes, in
// particular open tables are still never uploaded, because countUnsynced and
// the upload use the same rules (see Utils/db.js).
//
// It only uploads. It does not touch stock counts or stock additions, which
// are uploaded when staff choose to.

export const BACKGROUND_SYNC_MS = 30 * 60 * 1000;
const JITTER_MS = 2 * 60 * 1000;

export function createBackgroundSync({
    countUnsynced,
    syncOrders,
    syncTables,
    withLock = (job) => job(),
    intervalMs = BACKGROUND_SYNC_MS,
    jitterMs = JITTER_MS,
    isOnline = () => globalThis.navigator?.onLine !== false,
    onResult = () => {},
    random = Math.random,
    setTimeoutFn = (...a) => setTimeout(...a),
    clearTimeoutFn = (...a) => clearTimeout(...a),
}) {
    let timer = null;
    let stopped = true;

    const report = (result) => {
        try {
            onResult(result);
        } catch {
            /* a listener must not break the sync */
        }
        return result;
    };

    /** One check-and-maybe-upload. Returns what happened. */
    async function run() {
        if (!isOnline()) return report({ ran: false, reason: "offline" });

        let waiting;
        try {
            waiting = await countUnsynced();
        } catch (error) {
            return report({ ran: false, reason: "failed", error });
        }
        if (waiting.total === 0) return report({ ran: false, reason: "nothing to sync" });

        try {
            const outcome = await withLock(async () => {
                // The Sync button may have just done this while we waited.
                const again = await countUnsynced();
                if (again.total === 0) return null;
                await syncOrders();
                await syncTables();
                return again;
            });
            if (!outcome) return report({ ran: false, reason: "nothing to sync" });
            return report({ ran: true, synced: outcome });
        } catch (error) {
            return report({ ran: false, reason: "failed", error });
        }
    }

    function schedule() {
        const wait = intervalMs + Math.floor(random() * jitterMs);
        timer = setTimeoutFn(async () => {
            await run();
            if (!stopped) schedule();
        }, wait);
    }

    return {
        start() {
            if (!stopped) return;
            stopped = false;
            schedule();
        },
        stop() {
            stopped = true;
            clearTimeoutFn(timer);
            timer = null;
        },
        runNow: run,
    };
}
