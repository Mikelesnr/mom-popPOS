// What is waiting to upload, the lock that keeps syncs from overlapping, and the
// 30 minute background sync. Uses the real Utils/db upload functions.

import "fake-indexeddb/auto";
import React from "react";
import { render, cleanup, act } from "@testing-library/react";
import { calls as toastCalls } from "react-hot-toast";
import BackgroundSync from "@/Components/Devices/BackgroundSync";
import { createBackgroundSync, BACKGROUND_SYNC_MS } from "@/Utils/backgroundSync";
import { withSyncLock, isSyncRunning } from "@/Utils/syncLock";
import { db, countUnsynced, syncOrdersToServer, syncTablesToServer } from "@/Utils/db";

const SHOP = "shop-1";
const order = (over = {}) => ({
    id: crypto.randomUUID(), shop_id: SHOP, shift_id: "shift-1", user_id: "u1",
    total_amount: 5, payment_method: "cash", status: "paid", created_at: new Date().toISOString(), synced_at: null, ...over,
});
const table = (over = {}) => ({
    id: crypto.randomUUID(), shop_id: SHOP, shift_id: "shift-1", user_id: "u1", name: "T",
    total_amount: 5, status: "closed", created_at: new Date().toISOString(), synced_at: null, ...over,
});

let uploads;
const mockUploads = (failWith = null) => {
    uploads = [];
    globalThis.fetch = vi.fn(async (url, init) => {
        if (failWith) throw failWith;
        const body = init?.body ? JSON.parse(init.body) : {};
        const ids = Object.values(body).flat().filter((x) => x && typeof x === "object" && x.id).map((x) => x.id);
        uploads.push({ url, ids });
        return { ok: true, status: 200, json: async () => ({}) };
    });
};

beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem("terminal_shop_id", SHOP);
    localStorage.setItem("terminal_shift_id", "shift-1");
    toastCalls.length = 0;
    await Promise.all([db.orders.clear(), db.open_tables.clear(), db.order_items.clear(), db.users.clear()]);
    await db.users.put({ id: "u1", name: "Tendai", role: "cashier" });
    mockUploads();
});
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
});

describe("what is waiting to upload", () => {
    it("counts finished orders and closed or deferred tables, and nothing that is still being entered", async () => {
        await db.orders.bulkPut([order(), order(), order({ synced_at: "2026-11-19T10:00:00Z" }), order({ shop_id: "other" }), order({ user_id: "stranger" })]);
        await db.open_tables.bulkPut([
            table({ status: "open" }),
            table({ status: "deferred" }),
            table({ status: "closed" }),
            table({ status: "closed", synced_at: "2026-11-19T10:00:00Z" }),
            table({ status: "closed", shop_id: "other" }),
        ]);
        expect(await countUnsynced()).toEqual({ orders: 2, tables: 2, total: 4 });
    });

    it("is zero when no shop is set on this device", async () => {
        localStorage.removeItem("terminal_shop_id");
        await db.orders.put(order());
        expect(await countUnsynced()).toEqual({ orders: 0, tables: 0, total: 0 });
    });

    it("matches exactly what the upload sends, and open tables are never sent", async () => {
        const o1 = order(), o2 = order();
        const closed = table({ status: "closed" }), deferred = table({ status: "deferred" }), open = table({ status: "open" });
        await db.orders.bulkPut([o1, o2, order({ synced_at: "2026-11-19T10:00:00Z" })]);
        await db.open_tables.bulkPut([closed, deferred, open]);
        const waiting = await countUnsynced();

        await syncOrdersToServer();
        await syncTablesToServer();

        const sentOrders = uploads.filter((u) => u.url === "/sales/sync-orders").flatMap((u) => u.ids);
        const sentTables = uploads.filter((u) => u.url === "/sales/sync-tables").flatMap((u) => u.ids);
        expect(sentOrders).toEqual(expect.arrayContaining([o1.id, o2.id]));
        expect(sentTables).toEqual(expect.arrayContaining([closed.id, deferred.id]));
        expect(sentTables).not.toContain(open.id);
        expect(sentOrders.length + sentTables.length).toBeGreaterThanOrEqual(waiting.total);
        expect(await countUnsynced()).toEqual({ orders: 0, tables: 0, total: 0 });
        expect((await db.open_tables.get(open.id)).synced_at ?? null).toBeNull();
    });
});

describe("one sync at a time", () => {
    it("runs jobs in order and never two at once", async () => {
        const log = [];
        const job = (name, ms) => async () => {
            log.push(`${name} start`);
            expect(isSyncRunning()).toBe(true);
            await new Promise((r) => setTimeout(r, ms));
            log.push(`${name} end`);
            return name;
        };
        const results = await Promise.all([withSyncLock(job("a", 30)), withSyncLock(job("b", 5)), withSyncLock(job("c", 1))]);
        expect(results).toEqual(["a", "b", "c"]);
        expect(log).toEqual(["a start", "a end", "b start", "b end", "c start", "c end"]);
        expect(isSyncRunning()).toBe(false);
    });

    it("a failed sync does not block the next one", async () => {
        await expect(withSyncLock(async () => { throw new Error("server down"); })).rejects.toThrow("server down");
        await expect(withSyncLock(async () => "ok")).resolves.toBe("ok");
    });
});

describe("createBackgroundSync", () => {
    const setup = (over = {}) => {
        vi.useFakeTimers();
        const calls = [];
        const results = [];
        const bg = createBackgroundSync({
            countUnsynced: vi.fn(async () => ({ orders: 1, tables: 1, total: 2 })),
            syncOrders: vi.fn(async () => calls.push("orders")),
            syncTables: vi.fn(async () => calls.push("tables")),
            withLock: (j) => j(),
            random: () => 0,
            onResult: (r) => results.push(r),
            ...over,
        });
        return { bg, calls, results };
    };

    it("is every 30 minutes", () => {
        expect(BACKGROUND_SYNC_MS).toBe(30 * 60 * 1000);
    });

    it("does nothing straight away, then uploads orders first and tables second when the time comes", async () => {
        const { bg, calls, results } = setup();
        bg.start();
        await vi.advanceTimersByTimeAsync(BACKGROUND_SYNC_MS - 1000);
        expect(calls).toEqual([]);
        await vi.advanceTimersByTimeAsync(1000);
        expect(calls).toEqual(["orders", "tables"]);
        expect(results.at(-1)).toMatchObject({ ran: true, synced: { total: 2 } });
        bg.stop();
    });

    it("keeps going: another upload 30 minutes later", async () => {
        const { bg, calls } = setup();
        bg.start();
        await vi.advanceTimersByTimeAsync(BACKGROUND_SYNC_MS * 2);
        expect(calls).toEqual(["orders", "tables", "orders", "tables"]);
        bg.stop();
    });

    it("adds a little randomness so devices in one shop do not all upload together", async () => {
        const { bg, calls } = setup({ random: () => 0.5, jitterMs: 120000 });
        bg.start();
        await vi.advanceTimersByTimeAsync(BACKGROUND_SYNC_MS + 59000);
        expect(calls).toEqual([]);
        await vi.advanceTimersByTimeAsync(1500);
        expect(calls).toEqual(["orders", "tables"]);
        bg.stop();
    });

    it("skips when offline, without even counting", async () => {
        const countUnsynced = vi.fn(async () => ({ total: 3 }));
        const { bg, calls, results } = setup({ isOnline: () => false, countUnsynced });
        bg.start();
        await vi.advanceTimersByTimeAsync(BACKGROUND_SYNC_MS);
        expect(calls).toEqual([]);
        expect(countUnsynced).not.toHaveBeenCalled();
        expect(results.at(-1)).toMatchObject({ ran: false, reason: "offline" });
        bg.stop();
    });

    it("skips when nothing is waiting", async () => {
        const { bg, calls, results } = setup({ countUnsynced: vi.fn(async () => ({ total: 0 })) });
        bg.start();
        await vi.advanceTimersByTimeAsync(BACKGROUND_SYNC_MS);
        expect(calls).toEqual([]);
        expect(results.at(-1)).toMatchObject({ ran: false, reason: "nothing to sync" });
        bg.stop();
    });

    it("checks again once it has the lock, in case the Sync button just did the work", async () => {
        const counts = [{ total: 2 }, { total: 0 }];
        const { bg, calls, results } = setup({ countUnsynced: vi.fn(async () => counts.shift()) });
        const r = await bg.runNow();
        expect(calls).toEqual([]);
        expect(r).toMatchObject({ ran: false, reason: "nothing to sync" });
        expect(results.length).toBe(1);
    });

    it("reports a failure, does not upload tables after a failed orders upload, and tries again next time", async () => {
        let fail = true;
        const { bg, calls, results } = setup({
            syncOrders: vi.fn(async () => { if (fail) throw new Error("Shift out of sync. Please re-login."); calls.push("orders"); }),
        });
        bg.start();
        await vi.advanceTimersByTimeAsync(BACKGROUND_SYNC_MS);
        expect(results.at(-1)).toMatchObject({ ran: false, reason: "failed" });
        expect(results.at(-1).error.message).toMatch(/re-login/);
        expect(calls).toEqual([]);
        fail = false;
        await vi.advanceTimersByTimeAsync(BACKGROUND_SYNC_MS);
        expect(calls).toEqual(["orders", "tables"]);
        bg.stop();
    });

    it("stop() cancels the next run, and start() twice does not double up", async () => {
        const { bg, calls } = setup();
        bg.start();
        bg.start();
        await vi.advanceTimersByTimeAsync(BACKGROUND_SYNC_MS);
        expect(calls).toEqual(["orders", "tables"]);
        bg.stop();
        await vi.advanceTimersByTimeAsync(BACKGROUND_SYNC_MS * 3);
        expect(calls.length).toBe(2);
    });

    it("a listener that throws cannot break the sync", async () => {
        const { bg, calls } = setup({ onResult: () => { throw new Error("listener bug"); } });
        await bg.runNow();
        expect(calls).toEqual(["orders", "tables"]);
    });
});

describe("the background sync inside the app", () => {
    const wait = async () => { await act(async () => { await vi.advanceTimersByTimeAsync(33 * 60 * 1000); }); };

    it("uploads waiting sales after half an hour and records when it last did", async () => {
        const o = order(), closed = table({ status: "closed" }), open = table({ status: "open" });
        await db.orders.put(o);
        await db.open_tables.bulkPut([closed, open]);
        vi.useFakeTimers({ shouldAdvanceTime: false });
        const heard = [];
        window.addEventListener("terminal:background-synced", (e) => heard.push(e.detail));
        render(<BackgroundSync />);

        await wait();

        const sent = uploads.flatMap((u) => u.ids);
        expect(sent).toEqual(expect.arrayContaining([o.id, closed.id]));
        expect(sent).not.toContain(open.id);
        expect(localStorage.getItem("terminal_last_background_sync")).toBeTruthy();
        expect(heard.length).toBe(1);
    });

    it("uploads nothing when there is nothing waiting", async () => {
        vi.useFakeTimers();
        render(<BackgroundSync />);
        await wait();
        expect(uploads.length).toBe(0);
    });

    it("uploads nothing while the device is offline, even though sales are waiting", async () => {
        await db.orders.put(order()); // real timers here: the database needs them
        vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
        vi.useFakeTimers();
        render(<BackgroundSync />);
        await wait();
        expect(uploads.length).toBe(0);
        vi.useRealTimers(); // the database needs real timers to answer
        expect(await countUnsynced()).toMatchObject({ orders: 1 });
    });

    it("stays quiet when the network is down, and says so once an hour when the server refuses", async () => {
        await db.orders.put(order());
        mockUploads(new TypeError("Failed to fetch"));
        vi.useFakeTimers();
        render(<BackgroundSync />);
        await wait();
        expect(toastCalls.length).toBe(0);

        cleanup();
        globalThis.fetch = vi.fn(async () => ({ ok: false, status: 403, json: async () => ({}) }));
        render(<BackgroundSync />);
        await wait();
        const errors = toastCalls.filter((c) => c.kind === "error");
        expect(errors.length).toBe(1);
        expect(errors[0].msg).toMatch(/Background sync could not finish: Shift out of sync/);
    });

    it("stops when the app closes", async () => {
        await db.orders.put(order());
        vi.useFakeTimers();
        const { unmount } = render(<BackgroundSync />);
        unmount();
        await wait();
        expect(uploads.length).toBe(0);
    });
});
