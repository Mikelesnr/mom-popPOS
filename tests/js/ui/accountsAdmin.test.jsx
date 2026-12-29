// Accountant's shop accounts, the system user list, and exception requests.
import React from "react";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { calls as toastCalls } from "react-hot-toast";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), delete: vi.fn() }));
vi.mock("axios", () => ({ default: api }));

import Admin from "@/Pages/Dashboards/Admin";
import Accountant from "@/Pages/Dashboards/Accountant";
import SystemUsers from "@/Components/Admin/SystemUsers";
import ExceptionRequests from "@/Components/Admin/ExceptionRequests";

beforeEach(() => {
    toastCalls.length = 0;
    api.get.mockReset();
    api.post.mockReset();
    api.delete.mockReset();
    globalThis.route = (name, arg) => `${name}:${arg ?? ""}`;
});
afterEach(() => {
    cleanup();
    delete globalThis.route;
    vi.restoreAllMocks();
});

describe("accountant: shop accounts", () => {
    const shops = [
        { id: "s1", name: "Harare Central", owners: ["owner@x.co"], status: "active", expires_at: "2027-01-30", days_remaining: 20, pending_request: false },
        { id: "s2", name: "Ruwa Bar", owners: [], status: "expired", expires_at: "2026-11-01", days_remaining: null, pending_request: true },
    ];

    beforeEach(() => {
        api.get.mockResolvedValue({ data: { shops, my_requests: [] } });
    });

    it("shows who has paid and who is overdue", async () => {
        render(<Accountant auth={{ user: { name: "Chipo" } }} />);
        expect(await screen.findByText("Paid up")).toBeTruthy();
        expect(screen.getByText("Overdue")).toBeTruthy();
        expect(screen.getByText(/20 days left/)).toBeTruthy();
        expect(screen.getByText("Exception pending")).toBeTruthy();
    });

    it("sends a payment reminder through the accountant route", async () => {
        api.post.mockResolvedValue({ data: { sent_to: 1 } });
        render(<Accountant auth={{ user: { name: "Chipo" } }} />);
        fireEvent.click((await screen.findAllByText("Send payment reminder"))[0]);
        await waitFor(() => expect(api.post).toHaveBeenCalledWith("accountant.shops.warn:s1", {}));
    });

    it("records a payment for the number of days entered", async () => {
        api.post.mockResolvedValue({ data: { expires_at: "2027-03-01" } });
        render(<Accountant auth={{ user: { name: "Chipo" } }} />);
        fireEvent.click((await screen.findAllByText("Record payment"))[0]);
        fireEvent.change(screen.getByDisplayValue("30"), { target: { value: "90" } });
        fireEvent.click(screen.getByText("Save payment"));
        await waitFor(() => expect(api.post).toHaveBeenCalledWith("accountant.shops.payments:s1", { days: 90 }));
    });

    it("shows full shop subscriptions with renew actions for accountant, without admin audit column", async () => {
        const paginated = {
            data: [
                {
                    id: "s1",
                    name: "Harare Central",
                    shop_type: "bar",
                    owners: [{ id: "o1", name: "Tatenda", email: "owner@x.co" }],
                    has_explicit_license: true,
                    license: {
                        paid_status: true,
                        expires_at: "2027-01-30",
                        days_remaining: 20,
                        is_currently_valid: true,
                        is_expiring_soon: false,
                    },
                },
            ],
            current_page: 1,
            last_page: 1,
            total: 1,
        };
        api.get.mockImplementation(async (url) => {
            if (url.startsWith("admin.shops.index")) return { data: paginated };
            return { data: { shops, my_requests: [] } };
        });
        api.post.mockResolvedValue({ data: {} });

        render(<Accountant auth={{ user: { name: "Chipo", role: "system_accountant" } }} />);

        expect(await screen.findByText("Tatenda")).toBeTruthy();
        expect(screen.queryByText("Last renewed by")).toBeNull();
        expect(screen.getByText("30d")).toBeTruthy();
        expect(screen.getByText("Extend")).toBeTruthy();
        expect(screen.queryByTitle("Deactivate")).toBeNull();

        fireEvent.click(screen.getByText("30d"));
        await waitFor(() => expect(api.post).toHaveBeenCalledWith("admin.shops.license.activate:s1", { days: 30 }));
    });
});

describe("admin and system staff dashboard visibility", () => {
    const adminShopsPayload = {
        data: [
            {
                id: "s1",
                name: "Harare Central",
                shop_type: "bar",
                owners: [{ id: "o1", name: "Tatenda", email: "owner@x.co" }],
                has_explicit_license: true,
                license: {
                    paid_status: true,
                    expires_at: "2027-01-30",
                    days_remaining: 20,
                    is_currently_valid: true,
                    is_expiring_soon: false,
                },
                last_renewed_by: {
                    id: "u9",
                    name: "Chipo Accountant",
                    role: "system_accountant",
                    action: "extend",
                    days: 30,
                    at: "2026-12-29T10:00:00Z",
                },
            },
        ],
        current_page: 1,
        last_page: 1,
        total: 1,
    };

    beforeEach(() => {
        api.get.mockImplementation(async (url) => {
            if (url.startsWith("admin.shops.index")) return { data: adminShopsPayload };
            if (url.startsWith("admin.exception-requests.index")) return { data: { requests: [] } };
            if (url.startsWith("admin.users.index")) return { data: [] };
            return { data: {} };
        });
    });

    it("shows who renewed the license and admin panels for system admin", async () => {
        render(<Admin auth={{ user: { name: "Michael", role: "admin" } }} />);

        expect(await screen.findByText("Chipo Accountant")).toBeTruthy();
        expect(screen.getByText("Last renewed by")).toBeTruthy();
        expect(screen.getByText("30d")).toBeTruthy();
        expect(screen.getByText("Extend")).toBeTruthy();
        expect(screen.getByTitle("Deactivate")).toBeTruthy();
        expect(screen.getByText("Exception requests")).toBeTruthy();
        expect(screen.getByText("System users")).toBeTruthy();
    });

    it("lets system staff view shop subscription info read-only without renewal actions or admin panels", async () => {
        render(<Admin auth={{ user: { name: "Tino", role: "system_staff" } }} />);

        expect(await screen.findByText("Harare Central")).toBeTruthy();
        expect(screen.getByText("Tatenda")).toBeTruthy();
        expect(screen.getByText("2027-01-30")).toBeTruthy();
        expect(screen.queryByText("Last renewed by")).toBeNull();
        expect(screen.queryByText("30d")).toBeNull();
        expect(screen.queryByText("Extend")).toBeNull();
        expect(screen.queryByTitle("Deactivate")).toBeNull();
        expect(screen.queryByText("Exception requests")).toBeNull();
        expect(screen.queryByText("System users")).toBeNull();
        expect(api.get).not.toHaveBeenCalledWith(expect.stringMatching(/admin\.users|admin\.exception-requests/));
    });
});

describe("admin: system users", () => {
    beforeEach(() => {
        api.get.mockResolvedValue({
            data: [
                { id: "u1", name: "Tendai", email: "t@x.co", role: "system_staff", is_self: false, is_root: false },
                { id: "u2", name: "Me", email: "me@x.co", role: "system_admin", is_self: true, is_root: true },
            ],
        });
    });

    it("lists system users, and only offers Remove for others", async () => {
        render(<SystemUsers />);
        expect(await screen.findByText("Tendai")).toBeTruthy();
        expect(screen.getAllByText("Remove").length).toBe(1);
    });

    it("creates a user without asking the admin for a password", async () => {
        api.post.mockResolvedValue({ data: { id: "u3" } });
        render(<SystemUsers />);
        await screen.findByText("Tendai");
        fireEvent.change(screen.getByPlaceholderText("Full name"), { target: { value: "Farai" } });
        fireEvent.change(screen.getByPlaceholderText("Email"), { target: { value: "f@x.co" } });
        fireEvent.click(screen.getByText("Add user"));
        await waitFor(() => expect(api.post).toHaveBeenCalledWith("admin.users.store:", { name: "Farai", email: "f@x.co", role: "system_staff" }));
        expect(screen.queryByPlaceholderText(/password/i)).toBeNull();
        expect(toastCalls.some((c) => c.kind === "success" && /temporary password has been emailed/.test(c.msg))).toBe(true);
    });

    it("removes a user only after confirmation", async () => {
        window.confirm = vi.fn(() => true);
        api.delete.mockResolvedValue({ data: {} });
        render(<SystemUsers />);
        fireEvent.click(await screen.findByText("Remove"));
        await waitFor(() => expect(api.delete).toHaveBeenCalledWith("admin.users.destroy:u1"));
    });

    it("sends a password reset by email", async () => {
        api.post.mockResolvedValue({ data: {} });
        render(<SystemUsers />);
        fireEvent.click((await screen.findAllByText("Send password reset"))[0]);
        await waitFor(() => expect(api.post).toHaveBeenCalledWith("admin.users.send-password-reset:u1"));
    });
});

describe("admin: exception requests", () => {
    it("approving adds the days and clears the request from the list", async () => {
        api.get.mockResolvedValue({ data: { requests: [{ id: 7, shop: "Ruwa Bar", days: 14, reason: "Late payment", requested_by: "Chipo" }] } });
        api.post.mockResolvedValue({ data: { approved: true } });
        render(<ExceptionRequests />);
        fireEvent.click(await screen.findByText("Approve"));
        await waitFor(() => expect(api.post).toHaveBeenCalledWith("admin.exception-requests.approve:7", { decision_note: null }));
        expect(toastCalls.some((c) => c.kind === "success" && /14 days added to Ruwa Bar/.test(c.msg))).toBe(true);
    });

    it("says so when nothing is waiting", async () => {
        api.get.mockResolvedValue({ data: { requests: [] } });
        render(<ExceptionRequests />);
        expect(await screen.findByText("No requests waiting.")).toBeTruthy();
    });
});
