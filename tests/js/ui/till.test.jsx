// The till's product grid and the quantity rules, plus the till compiling with
// its new layout. One tap adds one item; the Qty keypad sets the next one only.

import "fake-indexeddb/auto";
import React, { useState } from "react";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import ProductGrid from "@/Components/Sales/Partials/ProductGrid";
import { ThemeProvider, useTheme } from "@/Components/Shell/ThemeProvider";

const products = [
    { id: "p-castle", name: "Castle Lager", selling_price: 2.6 },
    { id: "p-chips", name: "Loaded Chips", selling_price: 4 },
    { id: "p-shot", name: "Gin", selling_price: 2, bottle_specs: { bottle_selling_price: 40 } },
];

// Holds the quantity the way the till does, so the reset is tested for real.
function Harness({ addToCart }) {
    const [qty, setQty] = useState(1);
    return (
        <>
            <div data-testid="qty">{qty}</div>
            <ProductGrid
                filteredProducts={products}
                addToCart={addToCart}
                activeColorClass="bg-blue-600"
                quantity={qty}
                onQuantityUsed={() => setQty(1)}
            />
            <button onClick={() => setQty(3)}>set-3</button>
        </>
    );
}

afterEach(cleanup);

describe("product grid", () => {
    it("one tap adds one of the product", () => {
        const add = vi.fn();
        render(<Harness addToCart={add} />);
        fireEvent.click(screen.getByText("Castle Lager"));
        expect(add).toHaveBeenCalledTimes(1);
        expect(add).toHaveBeenCalledWith(products[0], { type: "unit" }, 1);
    });

    it("the quantity set in advance applies to the next product only", () => {
        const add = vi.fn();
        render(<Harness addToCart={add} />);
        fireEvent.click(screen.getByText("set-3"));
        fireEvent.click(screen.getByText("Castle Lager"));
        expect(add).toHaveBeenLastCalledWith(products[0], { type: "unit" }, 3);
        expect(screen.getByTestId("qty").textContent).toBe("1");
        fireEvent.click(screen.getByText("Loaded Chips"));
        expect(add).toHaveBeenLastCalledWith(products[1], { type: "unit" }, 1);
    });

    it("a sized product (bottle) opens the size choice instead of adding straight away", () => {
        const add = vi.fn();
        render(<Harness addToCart={add} />);
        fireEvent.click(screen.getByText("Gin"));
        expect(add).not.toHaveBeenCalled();
        const dialog = screen.getByText("Shot").closest("div.fixed") || document.body;
        expect(within(dialog).getByText("Double")).toBeTruthy();
    });

    it("every tile is a real touch target on a phone (at least 64px tall)", () => {
        render(<Harness addToCart={() => {}} />);
        const tile = screen.getByText("Castle Lager").closest("button");
        expect(tile.className).toMatch(/min-h-\[64px\]/);
        expect(tile.className).toMatch(/sm:min-h-\[84px\]/);
        expect(tile.className).toMatch(/lg:min-h-\[96px\]/);
    });
});

describe("theme switch tells the till", () => {
    it("choosing a theme fires the event the till listens for", () => {
        window.matchMedia = vi.fn(() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
        localStorage.clear();
        const heard = vi.fn();
        window.addEventListener("terminal-theme-changed", heard);
        const Btn = () => {
            const { setTheme } = useTheme();
            return <button onClick={() => setTheme("dark")}>go</button>;
        };
        render(<ThemeProvider><Btn /></ThemeProvider>);
        fireEvent.click(screen.getByText("go"));
        expect(heard).toHaveBeenCalled();
        window.removeEventListener("terminal-theme-changed", heard);
    });
});

describe("the till compiles and exports its component", () => {
    it("loads", async () => {
        const mod = await import("@/Components/Sales/TerminalPointOfSale");
        expect(typeof mod.default).toBe("function");
    });
});
