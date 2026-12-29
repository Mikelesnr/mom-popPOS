// The three staff dashboards, now inside the staff shell. Their screens are
// stand-ins here (they have their own tests); this checks the frame around them:
// the same navigation items, the pop-up for Recipes, remembering the screen, and
// that the old header and drop-down navigation are gone.

import React from "react";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import { ThemeProvider } from "@/Components/Shell/ThemeProvider";

vi.mock("@/Components/Sales/TerminalPointOfSale", () => ({ default: () => "TerminalPointOfSale-SCREEN" }));
vi.mock("@/Components/Stock/ProductForm", () => ({ default: () => "ProductForm-SCREEN" }));
vi.mock("@/Components/Stock/EditProductForm", () => ({ default: () => "EditProductForm-SCREEN" }));
vi.mock("@/Components/Stock/AddStockWorksheet", () => ({ default: () => "AddStockWorksheet-SCREEN" }));
vi.mock("@/Components/Stock/WasteLogForm", () => ({ default: () => "WasteLogForm-SCREEN" }));
vi.mock("@/Components/Stock/StockCountWorksheet", () => ({ default: () => "StockCountWorksheet-SCREEN" }));
vi.mock("@/Components/Cashup/Cashup", () => ({ default: () => "Cashup-SCREEN" }));
vi.mock("@/Components/Expenses/ExpenseManager", () => ({ default: () => "ExpenseManager-SCREEN" }));
vi.mock("@/Components/Sales/ALLTables", () => ({ default: () => "AllTables-SCREEN" }));
vi.mock("@/Components/Audit/AuditComponent", () => ({ default: () => "AuditComponent-SCREEN" }));
vi.mock("@/Components/Stock/RecipesManager", () => ({ default: (props) => (props.open ? "RECIPES-POPUP" : null) }));
vi.mock("@/Components/Shop/StaffList", () => ({ default: () => "StaffList-SCREEN" }));
vi.mock("@/Components/Devices/DevicesManager", () => ({ default: () => "DevicesManager-SCREEN" }));

import ShopManager from "@/Pages/Dashboards/ShopManager";
import Manager from "@/Pages/Dashboards/Manger";
import Cashier from "@/Pages/Dashboards/Cashier";

const auth = (role) => ({ user: { id: "u1", name: "Chloe A.", role, shop_id: "shop-1" } });

beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("terminal_shop_id", "shop-1");
    document.documentElement.classList.remove("dark", "app-locked");
    window.matchMedia = vi.fn(() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
    globalThis.route = (n) => `/${n}`;
});
afterEach(() => {
    cleanup();
    delete globalThis.route;
});

const mount = (Dashboard, role) =>
    render(
        <ThemeProvider>
            <Dashboard auth={auth(role)} />
        </ThemeProvider>,
    );
const menu = () => fireEvent.click(screen.getByLabelText("Open navigation"));
const goTo = (label) => {
    menu();
    fireEvent.click(within(screen.getByRole("dialog")).getByText(label));
};

describe("every dashboard", () => {
    it.each([
        ["shop manager", ShopManager, "shop_manager"],
        ["manager", Manager, "manager"],
        ["cashier", Cashier, "cashier"],
    ])("the %s dashboard has no header and no drop-down navigation any more", (_n, Dashboard, role) => {
        const { container } = mount(Dashboard, role);
        expect(container.querySelector("header")).toBeNull();
        expect(screen.queryByText("Store Management Console")).toBeNull();
        expect(screen.queryByText(/Dashboard$/)).toBeNull();
        expect(screen.getByLabelText("Open navigation")).toBeTruthy();
        expect(screen.getByLabelText("Log out")).toBeTruthy();
    });

    it.each([
        ["shop manager", ShopManager, "shop_manager"],
        ["manager", Manager, "manager"],
        ["cashier", Cashier, "cashier"],
    ])("the %s starts on the till, which fills the frame", (_n, Dashboard, role) => {
        const { container } = mount(Dashboard, role);
        expect(screen.getByText("TerminalPointOfSale-SCREEN")).toBeTruthy();
        expect(container.querySelector("main > div").className).toMatch(/h-full/);
        expect(container.querySelector("main").className).toMatch(/overflow-hidden/); // the till does not scroll
    });
});

describe("shop manager", () => {
    it("keeps every navigation item", () => {
        mount(ShopManager, "shop_manager");
        menu();
        const dialog = screen.getByRole("dialog");
        for (const label of ["POS Terminal", "Manage Tables", "Add Product", "Edit Product", "Add Stock", "Waste Log", "Stock Count", "Cashup", "Expenses", "Staff", "Devices", "Audit", "Recipes"]) {
            expect(within(dialog).getByText(label)).toBeTruthy();
        }
    });

    it("switches screens, remembers the one open, and forms scroll", () => {
        const { container } = mount(ShopManager, "shop_manager");
        goTo("Cashup");
        expect(screen.getByText("Cashup-SCREEN")).toBeTruthy();
        expect(screen.queryByText("TerminalPointOfSale-SCREEN")).toBeNull();
        expect(localStorage.getItem("terminalView")).toBe("cashup");
        expect(container.querySelector("main").className).toMatch(/overflow-y-auto/);
        expect(container.querySelector("main > div").className).toMatch(/p-4/);
    });

    it("opens on the screen that was open before (quick staff switching)", () => {
        localStorage.setItem("terminalView", "stock-count");
        mount(ShopManager, "shop_manager");
        expect(screen.getByText("StockCountWorksheet-SCREEN")).toBeTruthy();
    });

    it("reaches every screen from the navigation", () => {
        mount(ShopManager, "shop_manager");
        const expectations = {
            "Manage Tables": "AllTables-SCREEN", "Add Product": "ProductForm-SCREEN", "Edit Product": "EditProductForm-SCREEN",
            "Add Stock": "AddStockWorksheet-SCREEN", "Waste Log": "WasteLogForm-SCREEN", "Stock Count": "StockCountWorksheet-SCREEN",
            Cashup: "Cashup-SCREEN", Expenses: "ExpenseManager-SCREEN", Staff: "StaffList-SCREEN", Devices: "DevicesManager-SCREEN", Audit: "AuditComponent-SCREEN",
            "POS Terminal": "TerminalPointOfSale-SCREEN",
        };
        for (const [label, text] of Object.entries(expectations)) {
            goTo(label);
            expect(screen.getByText(text)).toBeTruthy();
        }
    });

    it("Recipes opens as a pop-up over the current screen instead of replacing it", () => {
        mount(ShopManager, "shop_manager");
        goTo("Cashup");
        goTo("Recipes");
        expect(screen.getByText("RECIPES-POPUP")).toBeTruthy();
        expect(screen.getByText("Cashup-SCREEN")).toBeTruthy(); // still underneath
        expect(localStorage.getItem("terminalView")).toBe("cashup");
    });
});

describe("manager", () => {
    it("has the manager's navigation including Devices and switches screens", () => {
        mount(Manager, "manager");
        menu();
        const dialog = screen.getByRole("dialog");
        expect(within(dialog).getByText("POS Terminal")).toBeTruthy();
        expect(within(dialog).getByText("Devices")).toBeTruthy();
        fireEvent.click(within(dialog).getByText("Devices"));
        expect(screen.getByText("DevicesManager-SCREEN")).toBeTruthy();
    });

    it("Recipes is a pop-up here too", () => {
        mount(Manager, "manager");
        goTo("Recipes");
        expect(screen.getByText("RECIPES-POPUP")).toBeTruthy();
    });
});

describe("cashier, bartender and waiter", () => {
    it.each(["cashier", "bartender", "waiter"])("a %s gets the till and stock count, nothing more", (role) => {
        mount(Cashier, role);
        menu();
        const dialog = screen.getByRole("dialog");
        expect(within(dialog).getAllByRole("button").map((b) => b.textContent).filter((t) => ["POS Terminal", "Stock Count"].includes(t)).length).toBe(2);
        expect(within(dialog).queryByText("Cashup")).toBeNull();
        expect(within(dialog).queryByText("Add Product")).toBeNull();
    });

    it("switches to stock count and back", () => {
        mount(Cashier, "waiter");
        goTo("Stock Count");
        expect(screen.getByText("StockCountWorksheet-SCREEN")).toBeTruthy();
        goTo("POS Terminal");
        expect(screen.getByText("TerminalPointOfSale-SCREEN")).toBeTruthy();
    });
});
