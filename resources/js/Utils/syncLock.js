// Utils/syncLock.js
//
// Runs sync jobs one after another. The Sync button and the background sync
// both upload the same unsynced records, so they must never run at the same
// moment, or a record could be sent twice.

let tail = Promise.resolve();
let active = 0;

/** Run `job` once every sync that was started before it has finished. */
export const withSyncLock = (job) => {
    const run = tail.then(async () => {
        active += 1;
        try {
            return await job();
        } finally {
            active -= 1;
        }
    });
    tail = run.catch(() => {}); // a failed sync must not block the next one
    return run;
};

/** True while a sync is running. */
export const isSyncRunning = () => active > 0;
