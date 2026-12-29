// Which layout each role gets. Till roles use the new staff layout (no header or
// top navigation, the whole display for selling, the device network still
// running). Owners, admins and the attendance terminal keep the original layout.

import "fake-indexeddb/auto";
import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import { __state } from "@inertiajs/react";
import { ThemeProvider } from "@/Components/Shell/ThemeProvider";

vi.mock("@/Layouts/AuthenticatedLayout", async () => {
    const React = await import("react");
    return { default: ({ children }) => React.createElement("div", { "data-testid": "original-layout" }, children) };
});
vi.mock("@/Pages/Dashboards/Admin", () => ({ default: () => "ADMIN-DASHBOARD" }));
vi.mock("@/Pages/Dashboards/Technician", () => ({ default: () => "TECHNICIAN-DASHBOARD" }));
vi.mock("@/Pages/Dashboards/Owner", () => ({ default: () => "OWNER-DASHBOARD" }));
vi.mock("@/Pages/Dashboards/ShopManager", () => ({ default: () => "SHOP-MANAGER-DASHBOARD" }));
vi.mock("@/Pages/Dashboards/Manger", () => ({ default: () => "MANAGER-DASHBOARD" }));
vi.mock("@/Pages/Dashboards/Cashier", () => ({ default: () => "CASHIER-DASHBOARD" }));

import Dashboard from "@/Pages/Dashboard";

const user = (role, shop_id = "shop-1") => ({ id: "u1", name: "Chloe A.", role, shop_id, email: "c@x.co" });

beforeEach(() => {
    localStorage.clear();
    window.matchMedia = vi.fn(() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
    globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ peers: [], messages: [] }) }));
    globalThis.RTCPeerConnection = class {};
    globalThis.route = (name) => `/${name}`;
});
afterEach(() => {
    cleanup();
    delete globalThis.RTCPeerConnection;
    delete globalThis.route;
});

const mount = (role, shop_id) => {
    __state.props = { auth: { user: user(role, shop_id) } };
    return render(
        <ThemeProvider>
            <Dashboard auth={__state.props.auth} shops={[]} />
        </ThemeProvider>,
    );
};

describe("till roles use the staff layout", () => {
    it.each([
        ["shop_manager", "SHOP-MANAGER-DASHBOARD"],
        ["manager", "MANAGER-DASHBOARD"],
        ["cashier", "CASHIER-DASHBOARD"],
        ["bartender", "CASHIER-DASHBOARD"],
        ["waiter", "CASHIER-DASHBOARD"],
    ])("%s", (role, screenText) => {
        mount(role);
        expect(screen.getByText(screenText)).toBeTruthy();
        expect(screen.queryByTestId("original-layout")).toBeNull();
    });

    it("the device network still starts for them (the status pill is there)", () => {
        mount("waiter");
        expect(screen.getByLabelText("Devices in this shop")).toBeTruthy();
    });
});

describe("everyone else keeps the original layout", () => {
    it.each([
        ["owner", "OWNER-DASHBOARD", null],
        ["admin", "ADMIN-DASHBOARD", null],
        ["system_staff", "ADMIN-DASHBOARD", null],
        ["system_technician", "TECHNICIAN-DASHBOARD", null],
    ])("%s", (role, screenText, shop) => {
        mount(role, shop);
        expect(screen.getByTestId("original-layout")).toBeTruthy();
        expect(screen.getByText(screenText)).toBeTruthy();
        expect(screen.queryByLabelText("Open navigation")).toBeNull();
    });

    it("the attendance terminal (staff role) is unchanged", () => {
        mount("staff");
        expect(screen.getByTestId("original-layout")).toBeTruthy();
        expect(screen.getByText("Attendance Terminal")).toBeTruthy();
    });
});
