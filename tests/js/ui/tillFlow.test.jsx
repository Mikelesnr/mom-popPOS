// The real till, rendered: phone layout (expanding ticket, floating Qty and
// table buttons, no swipe) and the Qty keypad, plus the tablet layout.
import "fake-indexeddb/auto";
import React from "react";
import { render, screen, fireEvent, waitFor, cleanup, act } from "@testing-library/react";
import { __state } from "@inertiajs/react";
import TerminalPointOfSale from "@/Components/Sales/TerminalPointOfSale";
import { db } from "@/Utils/db";

const catalog = {
    menu: [
        {
            id: "c1",
            name: "Drinks",
            products: [
                { id: "p1", name: "Castle Lager", selling_price: 2.6, cost_price: 1 },
                { id: "p2", name: "Loaded Chips", selling_price: 4, cost_price: 1 },
            ],
        },
    ],
    shot_sizes: [],
};

beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem("terminal_shop_id", "shop-1");
    await db.catalogs.clear();
    __state.props = { auth: { user: { id: "u1", name: "Tendai", shop_id: "shop-1", role: "cashier" } } };
    globalThis.fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => catalog }));
    window.matchMedia = vi.fn(() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
    globalThis.RTCPeerConnection = class {};
});
afterEach(() => {
    cleanup();
    delete globalThis.RTCPeerConnection;
});

const till = () => render(<TerminalPointOfSale />);

describe("phone layout", () => {
    it("has the floating Qty and open tables buttons, and no swipe", async () => {
        const { container } = till();
        await screen.findByText("Castle Lager");
        expect(screen.getByLabelText("View open tables")).toBeTruthy();
        expect(screen.getByLabelText(/Quantity 1\. Tap to set how many/)).toBeTruthy();
        // no swipe pager left in the phone layout
        expect(container.innerHTML).not.toMatch(/activeView|swipe/i);
    });

    it("one tap adds one item to the ticket", async () => {
        till();
        fireEvent.click(await screen.findByText("Castle Lager"));
        await waitFor(() => expect(screen.getByText(/1 item/)).toBeTruthy());
    });

    it("the ticket is a bar that expands when tapped, and never opens by itself", async () => {
        till();
        fireEvent.click(await screen.findByText("Castle Lager"));
        const bar = await screen.findByRole("button", { expanded: false });
        expect(bar.getAttribute("aria-expanded")).toBe("false");
        fireEvent.click(bar);
        expect(bar.getAttribute("aria-expanded")).toBe("true");
        fireEvent.click(bar);
        expect(bar.getAttribute("aria-expanded")).toBe("false");
    });

    it("after a Qty of 4, only the next product is 4: the second product is back to 1", async () => {
        till();
        await screen.findByText("Castle Lager");
        fireEvent.click(screen.getByLabelText(/Quantity 1\. Tap to set how many/));
        fireEvent.click(screen.getByText("4", { selector: "button, [role=button]" }));
        fireEvent.click(screen.getByText("OK"));
        await waitFor(() => expect(screen.getByLabelText(/Quantity 4\./)).toBeTruthy());
        fireEvent.click(screen.getByText("Castle Lager"));
        await waitFor(() => expect(screen.getByLabelText(/Quantity 1\./)).toBeTruthy());
        fireEvent.click(screen.getByText("Loaded Chips"));
        await waitFor(() => expect(screen.getByText(/5 items/)).toBeTruthy());
    });

    it("Qty opens the keypad; the number sets how many the next product adds, then it resets", async () => {
        till();
        await screen.findByText("Castle Lager");
        fireEvent.click(screen.getByLabelText(/Quantity 1\. Tap to set how many/));
        expect(screen.getByText("How many?")).toBeTruthy();
        // type 3 on the keypad
        const key3 = screen.getByText("3", { selector: "button, [role=button]" });
        fireEvent.click(key3);
        const ok = screen.queryByText(/^OK$|^Enter$|^Done$|^Confirm$/i);
        if (ok) fireEvent.click(ok);
        await waitFor(() => expect(screen.queryByText("How many?")).toBeNull());
        expect(screen.getByLabelText(/Quantity 3\./)).toBeTruthy();
        fireEvent.click(screen.getByText("Castle Lager"));
        await waitFor(() => expect(screen.getByText(/3 items/)).toBeTruthy());
        expect(screen.getByLabelText(/Quantity 1\./)).toBeTruthy();
    });
});

// Evaluates the min-width / min-height queries the till uses, against the window size set in the test.
const sized = (w, h) => {
    window.innerWidth = w;
    window.innerHeight = h;
    window.matchMedia = vi.fn((q) => {
        const ok = q.split(" and ").every((part) => {
            const m = /\((min|max)-(width|height): (\d+)px\)/.exec(part);
            if (!m) return false;
            const val = m[2] === "width" ? w : h;
            return m[1] === "min" ? val >= Number(m[3]) : val <= Number(m[3]);
        });
        return { matches: ok, addEventListener() {}, removeEventListener() {} };
    });
};

describe("which layout a device gets", () => {
    it("a phone in portrait gets the phone layout", async () => {
        sized(390, 844);
        till();
        await screen.findByText("Castle Lager");
        expect(screen.getByLabelText("View open tables")).toBeTruthy();
        expect(screen.queryByText("View My Open Tables")).toBeNull();
    });

    it("on a phone (<768px), Qty resets to 1 after adding one product so the next item is not multiplied", async () => {
        sized(390, 844);
        till();
        await screen.findByText("Castle Lager");
        fireEvent.click(screen.getByLabelText(/Quantity 1\. Tap to set how many/));
        fireEvent.click(screen.getByText("5", { selector: "button, [role=button]" }));
        fireEvent.click(screen.getByText("OK"));
        await waitFor(() => expect(screen.getByLabelText(/Quantity 5\./)).toBeTruthy());

        fireEvent.click(screen.getByText("Castle Lager"));
        await waitFor(() => expect(screen.getByLabelText(/Quantity 1\./)).toBeTruthy());

        fireEvent.click(screen.getByText("Loaded Chips"));
        await waitFor(() => expect(screen.getByText(/6 items/)).toBeTruthy());
    });

    it("a phone turned sideways still gets the phone layout, not side by side", async () => {
        sized(844, 390);
        till();
        await screen.findByText("Castle Lager");
        expect(screen.getByLabelText("View open tables")).toBeTruthy();
        expect(screen.queryByText("View My Open Tables")).toBeNull();
    });

    it("a tablet gets the side by side layout in either orientation", async () => {
        sized(1024, 768);
        till();
        await screen.findByText("Castle Lager");
        expect(screen.getByText("View My Open Tables")).toBeTruthy();
        expect(screen.queryByLabelText("View open tables")).toBeNull();
    });
});

describe("tablet and larger", () => {
    beforeEach(() => {
        sized(1024, 768);
    });

    it("shows the normal View My Open Tables button and the Qty button beside the tabs, not the floating phone buttons", async () => {
        till();
        await screen.findByText("Castle Lager");
        expect(screen.getByText("View My Open Tables")).toBeTruthy();
        expect(screen.queryByLabelText("View open tables")).toBeNull();
        expect(screen.getAllByLabelText(/Quantity 1\. Tap to set how many/).length).toBe(1);
    });

    it("each product appears once, so the grid is not duplicated", async () => {
        till();
        await screen.findByText("Castle Lager");
        expect(screen.getAllByText("Castle Lager").length).toBe(1);
        expect(screen.getAllByText("Loaded Chips").length).toBe(1);
    });
});

describe("barcode scanner", () => {
    it("uses the Qty multiplier once, then adds one to the same line", async () => {
        catalog.menu[0].products[0].barcode = "6001234";
        till();
        await screen.findByText("Castle Lager");
        fireEvent.click(screen.getByLabelText(/Quantity 1\. Tap to set how many/));
        fireEvent.click(screen.getByText("4", { selector: "button, [role=button]" }));
        fireEvent.click(screen.getByText("OK"));
        await screen.findByLabelText(/Quantity 4\./);

        const scan = () => [..."6001234", "Enter"].forEach((key) => fireEvent.keyDown(document.body, { key }));
        act(() => scan());
        await waitFor(() => expect(screen.getByText(/4 items/)).toBeTruthy());
        act(() => scan());
        await waitFor(() => expect(screen.getByText(/5 items/)).toBeTruthy());
    });
});
