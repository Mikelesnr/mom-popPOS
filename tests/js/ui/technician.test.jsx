import React from "react";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { calls as toastCalls } from "react-hot-toast";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("axios", () => ({ default: api }));

import Technician from "@/Pages/Dashboards/Technician";

beforeEach(() => {
    toastCalls.length = 0;
    api.get.mockReset();
    api.post.mockReset();
    window.confirm = vi.fn(() => true);
    globalThis.route = (name, arg) => {
        if (Array.isArray(arg)) return `${name}:${arg.join(",")}`;
        return `${name}:${arg ?? ""}`;
    };
});
afterEach(() => {
    cleanup();
    delete globalThis.route;
    vi.restoreAllMocks();
});

const overviewPayload = {
    health: {
        overall: "operational",
        database: { status: "ok", latency_ms: 3, driver: "mysql" },
        cache: { status: "ok", latency_ms: 1, driver: "database" },
        storage: { status: "ok" },
        queue: { connection: "database", pending_jobs: 0, failed_jobs: 0, recent_failed: [] },
        mesh: { stun_configured: true, stun_count: 1, turn_configured: false },
        mail: { mailer: "smtp" },
        runtime: { php: "8.5.1", laravel: "13.0.0", app_env: "production" },
    },
    traffic: {
        requests_5m: 42,
        requests_15m: 120,
        requests_60m: 380,
        sync_requests_60m: 140,
        errors_4xx_60m: 2,
        errors_5xx_60m: 0,
        avg_latency_ms: 18,
        series: [{ time: "14:45", requests: 12, sync_requests: 5, errors_5xx: 0, avg_ms: 16 }],
        recent_errors: [],
    },
    activity: {
        total_shops: 1,
        active_licenses: 1,
        expired_licenses: 0,
        total_devices: 2,
        online_devices: 1,
        disabled_devices: 0,
        orders_last_hour: 19,
        orders_24h: 112,
        tables_24h: 24,
        open_shifts: 1,
        active_sessions: 4,
    },
    recent_log_errors: [],
    shops: [
        {
            id: "shop-1",
            name: "Borrowdale Lounge",
            shop_type: "restobar",
            license_status: "active",
            owners_count: 1,
            managers_count: 1,
            devices_count: 2,
            online_devices_count: 1,
            disabled_devices_count: 0,
            last_sync_at: "2026-12-29T12:30:00Z",
        },
    ],
};

const openedShopPayload = {
    shop: {
        id: "shop-1",
        name: "Borrowdale Lounge",
        license_status: "active",
        expires_at: "2027-01-29",
        open_shifts: 1,
        orders_24h: 112,
    },
    accounts: [
        { id: "u-owner", name: "Rudo Owner", email: "rudo@x.co", role: "owner" },
        { id: "u-mgr", name: "Tendai SM", email: "tendai@x.co", role: "shop_manager" },
    ],
    devices: [
        { device_id: "d-tablet", name: "Owner iPad", user_name: "Rudo Owner", online: false, removed: false, last_sync_at: null },
        { device_id: "d-old", name: "Lost Phone", user_name: "Tendai SM", online: false, removed: true, last_sync_at: null },
    ],
};

describe("technician console", () => {
    beforeEach(() => {
        api.get.mockImplementation(async (url) => {
            if (url.startsWith("technician.overview")) return { data: overviewPayload };
            if (url.startsWith("technician.shops.show")) return { data: openedShopPayload };
            return { data: {} };
        });
        api.post.mockResolvedValue({ data: { ok: true, message: "Reset email sent to rudo@x.co." } });
    });

    it("shows system health, outage monitor, traffic metrics, and shop list", async () => {
        render(<Technician auth={{ user: { name: "Kuda Tech" } }} />);

        expect(await screen.findByText("Operational")).toBeTruthy();
        expect(screen.getByText("3 ms")).toBeTruthy();
        expect(screen.getByText("380")).toBeTruthy();
        expect(screen.getByText("Borrowdale Lounge")).toBeTruthy();
    });

    it("opens a shop, triggers owner/manager password reset, and disables or reactivates a stolen device", async () => {
        render(<Technician auth={{ user: { name: "Kuda Tech" } }} />);

        fireEvent.click(await screen.findByText("Open shop"));
        expect(await screen.findByText("Rudo Owner")).toBeTruthy();
        expect(screen.getByText("Tendai SM")).toBeTruthy();
        expect(screen.getByText("Owner iPad")).toBeTruthy();

        const resetButtons = screen.getAllByText("Send password reset");
        fireEvent.click(resetButtons[0]);
        await waitFor(() =>
            expect(api.post).toHaveBeenCalledWith("technician.shops.users.send-password-reset:shop-1,u-owner"),
        );

        fireEvent.click(screen.getByText("Disable device"));
        await waitFor(() =>
            expect(api.post).toHaveBeenCalledWith("technician.shops.devices.disable:shop-1,d-tablet"),
        );

        fireEvent.click(screen.getByText("Reactivate"));
        await waitFor(() =>
            expect(api.post).toHaveBeenCalledWith("technician.shops.devices.reactivate:shop-1,d-old"),
        );
    });
});
