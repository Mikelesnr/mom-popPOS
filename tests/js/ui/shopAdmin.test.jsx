// Client features: tax on slips, missing kitchen and bar warnings, the device list
// with Remove, the tax rate, the export links, and the message for a removed device.
import React from "react";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { calls as toastCalls } from "react-hot-toast";
import { taxNote } from "@/Utils/receipt";
import { missingStations } from "@/Utils/stations";
import StationAlerts from "@/Components/Devices/StationAlerts";
import ShopAdmin from "@/Components/Devices/ShopAdmin";
import ShopExports from "@/Components/Shop/ShopExports";
import { handleSyncError } from "@/Utils/SyncUtils";

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe("tax on slips", () => {
    it("no tax line when no rate is set", () => {
        expect(taxNote(100, null)).toBeNull();
        expect(taxNote(100, "")).toBeNull();
        expect(taxNote(100, 0)).toBeNull();
    });

    it("shows the tax included in the total at the shop's rate", () => {
        expect(taxNote(115, 15)).toBe("Includes tax 15%: $15.00");
        expect(taxNote(10, "12.5")).toBe("Includes tax 12.5%: $1.11");
    });
});

describe("missing kitchen and bar devices", () => {
    it("lists kitchens and bars that are used but not connected, not the ones that are", () => {
        const out = missingStations({
            kitchens: [{ id: "k1", name: "Hot kitchen" }, { id: "k2", name: "Pass" }],
            bars: [{ id: "b1", name: "Main bar" }],
            peers: [{ id: "k2" }],
            selfId: "me",
        });
        expect(out).toEqual([
            { id: "k1", name: "Hot kitchen", kind: "Kitchen" },
            { id: "b1", name: "Main bar", kind: "Bar" },
        ]);
    });

    it("never warns about this device itself", () => {
        expect(missingStations({ kitchens: [{ id: "me", name: "Me" }], selfId: "me" })).toEqual([]);
    });

    it("the toast says what is off, does not block clicks around it, and can be closed", () => {
        const { container, rerender } = render(<StationAlerts missing={[]} />);
        expect(container.innerHTML).toBe("");

        rerender(<StationAlerts missing={[{ id: "k1", name: "Hot kitchen", kind: "Kitchen" }]} />);
        const alert = screen.getByRole("alert");
        expect(alert.textContent).toMatch(/Hot kitchen \(kitchen\) is offline. Kitchen tickets will not print/);
        expect(alert.parentElement.className).toContain("pointer-events-none");
        expect(alert.className).toContain("pointer-events-auto");

        fireEvent.click(screen.getByLabelText("Dismiss Hot kitchen notification"));
        expect(screen.queryByRole("alert")).toBeNull();

        // Reappears if it goes back online and later disconnects again
        rerender(<StationAlerts missing={[]} />);
        rerender(<StationAlerts missing={[{ id: "k1", name: "Hot kitchen", kind: "Kitchen" }]} />);
        expect(screen.getByRole("alert")).toBeTruthy();
    });
});

describe("device list and tax rate (managers)", () => {
    const devices = [
        { device_id: "d1", name: "Bar", user_name: "Tendai", online: true, removed: false, last_sync_at: null },
        { device_id: "d2", name: "Old phone", user_name: "Farai", online: false, removed: true, last_sync_at: null },
    ];

    beforeEach(() => {
        globalThis.fetch = vi.fn(async (url, init) => {
            if (url === "/shops/s1/devices") return { ok: true, status: 200, json: async () => ({ devices }) };
            return { ok: true, status: 200, json: async () => ({}) };
        });
        window.confirm = vi.fn(() => true);
    });

    it("is not shown to anyone who cannot manage the shop", () => {
        const { container } = render(<ShopAdmin shopId="s1" canManage={false} />);
        expect(container.innerHTML).toBe("");
        expect(globalThis.fetch).not.toHaveBeenCalled();
    });

    it("lists every device with its state, with Deactivate on active and Reactivate on deactivated devices", async () => {
        render(<ShopAdmin shopId="s1" canManage shopSettings={{ taxRate: null }} />);
        expect(await screen.findByText("Bar")).toBeTruthy();
        expect(screen.getByText("Online")).toBeTruthy();
        expect(screen.getByText("Deactivated")).toBeTruthy();
        expect(screen.getAllByText("Deactivate").length).toBe(1);
        expect(screen.getAllByText("Reactivate").length).toBe(1);
    });

    it("Deactivate asks first, then deactivates the device on the server", async () => {
        render(<ShopAdmin shopId="s1" canManage shopSettings={{ taxRate: null }} />);
        fireEvent.click(await screen.findByText("Deactivate"));
        await waitFor(() =>
            expect(globalThis.fetch).toHaveBeenCalledWith(
                "/shops/s1/devices/d1/wipe",
                expect.objectContaining({ method: "POST" }),
            ),
        );
        expect(toastCalls.some((c) => c.kind === "success" && /has been deactivated/.test(c.msg))).toBe(true);
    });

    it("Reactivate restores a deactivated device on the server", async () => {
        render(<ShopAdmin shopId="s1" canManage shopSettings={{ taxRate: null }} />);
        fireEvent.click(await screen.findByText("Reactivate"));
        await waitFor(() =>
            expect(globalThis.fetch).toHaveBeenCalledWith(
                "/shops/s1/devices/d2/reactivate",
                expect.objectContaining({ method: "POST" }),
            ),
        );
        expect(toastCalls.some((c) => c.kind === "success" && /has been reactivated/.test(c.msg))).toBe(true);
    });

    it("does not deactivate anything when the manager says no", async () => {
        window.confirm = vi.fn(() => false);
        render(<ShopAdmin shopId="s1" canManage shopSettings={{ taxRate: null }} />);
        fireEvent.click(await screen.findByText("Deactivate"));
        expect(globalThis.fetch.mock.calls.some(([u]) => String(u).includes("/wipe"))).toBe(false);
    });

    it("saves a tax rate, and blank means no tax", async () => {
        const applied = vi.fn();
        render(<ShopAdmin shopId="s1" canManage shopSettings={{ taxRate: null }} applyShopSettings={applied} />);
        await screen.findByText("Bar");
        fireEvent.change(screen.getByLabelText("Tax rate (%)"), { target: { value: "15" } });
        fireEvent.click(screen.getByText("Save"));
        await waitFor(() => expect(applied).toHaveBeenCalledWith({ tax_rate: 15 }));
        const put = globalThis.fetch.mock.calls.find(([u]) => u === "/shops/s1/tax");
        expect(JSON.parse(put[1].body)).toEqual({ tax_rate: 15 });

        fireEvent.change(screen.getByLabelText("Tax rate (%)"), { target: { value: "" } });
        fireEvent.click(screen.getByText("Save"));
        await waitFor(() => expect(applied).toHaveBeenLastCalledWith({ tax_rate: null }));
    });
});

describe("export links (owners)", () => {
    it("links the sales and stock downloads for the chosen shop and dates", () => {
        render(<ShopExports shops={[{ id: "s9", name: "Harare Central" }]} />);
        const sales = screen.getByText(/Sales and tables/).closest("a");
        expect(sales.getAttribute("href")).toMatch(/^\/shops\/s9\/exports\/sales\.csv\?from=\d{4}-\d{2}-\d{2}&to=\d{4}-\d{2}-\d{2}$/);
        expect(screen.getByText(/Stock \(CSV\)/).closest("a").getAttribute("href")).toBe("/shops/s9/exports/stock.csv");
    });

    it("shows nothing to someone with no shops", () => {
        const { container } = render(<ShopExports shops={[]} />);
        expect(container.innerHTML).toBe("");
    });
});

describe("a removed device", () => {
    it("is told plainly, rather than a generic sync failure", async () => {
        const res = { ok: false, status: 403, json: async () => ({ error: "device_blacklisted", message: "This device has been removed from the shop." }) };
        expect(await handleSyncError(res)).toBe("This device has been removed from the shop.");
    });
});
