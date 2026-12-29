// The technician's log errors are paged: Newer and Older move through the pages.
import React from "react";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock("axios", () => ({ default: api }));

import Technician from "@/Pages/Dashboards/Technician";

const page = (n) => ({
    server_time: "now",
    health: {},
    traffic: {},
    activity: {},
    shops: [],
    recent_log_errors: {
        data: [{ at: `2026-12-30 0${n}:00`, level: "ERROR", message: `error on page ${n}` }],
        page: n,
        last_page: 3,
        total: 25,
    },
});

beforeEach(() => {
    api.get.mockReset();
    globalThis.route = (name) => name;
    api.get.mockImplementation(async (_name, opts) => ({ data: page(opts?.params?.errors_page ?? 1) }));
});
afterEach(() => {
    cleanup();
    delete globalThis.route;
});

describe("technician log errors", () => {
    it("shows the current page and how many errors there are", async () => {
        render(<Technician auth={{ user: { name: "Tech" } }} />);
        expect(await screen.findByText(/error on page 1/)).toBeTruthy();
        expect(screen.getByText(/Page 1 of 3 \(25 errors\)/)).toBeTruthy();
    });

    it("Older asks the server for the next page, and Newer goes back", async () => {
        render(<Technician auth={{ user: { name: "Tech" } }} />);
        await screen.findByText(/error on page 1/);
        fireEvent.click(screen.getByText("Older"));
        await waitFor(() => expect(screen.getByText(/error on page 2/)).toBeTruthy());
        expect(api.get).toHaveBeenLastCalledWith("technician.overview", expect.objectContaining({ params: expect.objectContaining({ errors_page: 2 }) }));
        fireEvent.click(screen.getByText("Newer"));
        await waitFor(() => expect(screen.getByText(/error on page 1/)).toBeTruthy());
    });

    it("Newer is disabled on the first page", async () => {
        render(<Technician auth={{ user: { name: "Tech" } }} />);
        await screen.findByText(/error on page 1/);
        expect(screen.getByText("Newer").disabled).toBe(true);
    });
});
