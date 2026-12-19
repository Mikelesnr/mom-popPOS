// The staff shell: floating menu, quick logout, full-screen navigation, theme.

import React, { useEffect } from "react";
import { render, screen, fireEvent, cleanup, within } from "@testing-library/react";
import StaffShell, { useShell } from "@/Components/Shell/StaffShell";
import { ThemeProvider } from "@/Components/Shell/ThemeProvider";

const auth = { user: { id: "u1", name: "Chloe A.", role: "shop_manager", shop_id: "s1" } };
const ITEMS = [
    { key: "pos", label: "POS Terminal" },
    { key: "stock", label: "Add Product" },
    { key: "cashup", label: "Cashup" },
];

let submitted;
beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove("dark", "app-locked");
    window.matchMedia = vi.fn(() => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
    globalThis.route = (name) => `/${name}`;
    submitted = [];
    vi.spyOn(HTMLFormElement.prototype, "submit").mockImplementation(function () {
        submitted.push({ action: this.getAttribute("action"), method: this.getAttribute("method") });
    });
});
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    delete globalThis.route;
});

const mount = (props = {}, child = <div>SCREEN</div>) =>
    render(
        <ThemeProvider>
            <StaffShell items={ITEMS} active="pos" onSelect={props.onSelect || (() => {})} auth={auth} {...props}>
                {child}
            </StaffShell>
        </ThemeProvider>,
    );
const openMenu = () => fireEvent.click(screen.getByLabelText("Open navigation"));

describe("the frame", () => {
    it("shows the screen and nothing else at the top: only two small floating buttons", () => {
        mount();
        expect(screen.getByText("SCREEN")).toBeTruthy();
        expect(screen.getByLabelText("Open navigation")).toBeTruthy();
        expect(screen.getByLabelText("Log out")).toBeTruthy();
        expect(screen.queryByRole("dialog")).toBeNull(); // the navigation is closed
        expect(screen.queryByText("POS Terminal")).toBeNull();
    });

    it("fills the display and stops the page itself scrolling or bouncing, then lets go when it closes", () => {
        const { unmount, container } = mount();
        expect(document.documentElement.classList.contains("app-locked")).toBe(true);
        expect(container.firstChild.className).toMatch(/fixed inset-0/);
        unmount();
        expect(document.documentElement.classList.contains("app-locked")).toBe(false);
    });

    it("lets forms scroll inside, and keeps the till from scrolling", () => {
        const { container, rerender } = mount({ scroll: true });
        const main = () => container.querySelector("main");
        expect(main().className).toMatch(/overflow-y-auto/);
        expect(main().className).toMatch(/overscroll-contain/);
        rerender(
            <ThemeProvider>
                <StaffShell items={ITEMS} active="pos" onSelect={() => {}} auth={auth} scroll={false}>
                    <div>SCREEN</div>
                </StaffShell>
            </ThemeProvider>,
        );
        expect(main().className).toMatch(/overflow-hidden/);
        expect(main().className).not.toMatch(/overflow-y-auto/);
    });

    it("leaves room for the floating buttons unless the screen places its own", () => {
        const { container, rerender } = mount();
        expect(container.querySelector("main").className).toMatch(/pt-16/);
        rerender(
            <ThemeProvider>
                <StaffShell items={ITEMS} active="pos" onSelect={() => {}} auth={auth} reserveTop={false}>
                    <div>SCREEN</div>
                </StaffShell>
            </ThemeProvider>,
        );
        expect(container.querySelector("main").className).not.toMatch(/pt-16/);
    });
});

describe("the navigation", () => {
    it("opens full screen with every screen, the staff name and role, and marks the current one", () => {
        mount();
        openMenu();
        const dialog = screen.getByRole("dialog", { name: "Navigation" });
        expect(dialog.className).toMatch(/fixed inset-0/);
        for (const i of ITEMS) expect(within(dialog).getByText(i.label)).toBeTruthy();
        expect(within(dialog).getByText("Chloe A.")).toBeTruthy();
        expect(within(dialog).getByText(/shop manager/)).toBeTruthy();
        expect(within(dialog).getByText("POS Terminal").closest("button").getAttribute("aria-current")).toBe("page");
        expect(within(dialog).getByText("Cashup").closest("button").getAttribute("aria-current")).toBeNull();
    });

    it("shows the shop name when this device knows it", () => {
        localStorage.setItem("terminal_shop_name", "The Bistro");
        mount();
        openMenu();
        expect(screen.getByText("The Bistro")).toBeTruthy();
    });

    it("choosing a screen goes there and closes the navigation", () => {
        const onSelect = vi.fn();
        mount({ onSelect });
        openMenu();
        fireEvent.click(screen.getByText("Cashup"));
        expect(onSelect).toHaveBeenCalledWith("cashup");
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("closes with the close button and with Escape", () => {
        mount();
        openMenu();
        fireEvent.click(screen.getByLabelText("Close navigation"));
        expect(screen.queryByRole("dialog")).toBeNull();
        openMenu();
        fireEvent.keyDown(window, { key: "Escape" });
        expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("fits any number of screens without scrolling: rows share the height", () => {
        const many = Array.from({ length: 12 }, (_, i) => ({ key: `k${i}`, label: `Screen ${i}` }));
        mount({ items: many });
        openMenu();
        const dialog = screen.getByRole("dialog");
        for (const i of many) expect(within(dialog).getByText(i.label)).toBeTruthy();
        const grid = within(dialog).getByText("Screen 0").closest("button").parentElement;
        expect(grid.className).toMatch(/auto-rows-fr/);
        expect(grid.className).toMatch(/h-full/);
        expect(dialog.innerHTML).not.toMatch(/overflow-y-auto|overflow-auto|overflow-scroll/);
    });
});

describe("theme switch in the navigation", () => {
    it("switches between light and dark and says which is on", () => {
        mount();
        openMenu();
        const light = screen.getByRole("button", { name: "Light" });
        const dark = screen.getByRole("button", { name: "Dark" });
        expect(light.getAttribute("aria-pressed")).toBe("true");
        fireEvent.click(dark);
        expect(document.documentElement.classList.contains("dark")).toBe(true);
        expect(screen.getByRole("button", { name: "Dark" }).getAttribute("aria-pressed")).toBe("true");
        expect(localStorage.getItem("terminal_theme")).toBe("dark");
        fireEvent.click(screen.getByRole("button", { name: "Light" }));
        expect(document.documentElement.classList.contains("dark")).toBe(false);
    });
});

describe("quick logout", () => {
    it("is one tap away without opening the navigation", () => {
        mount();
        fireEvent.click(screen.getByLabelText("Log out"));
        expect(submitted).toEqual([{ action: "/logout", method: "post" }]);
    });

    it("forgets the open screen but keeps this device paired to its shop", () => {
        localStorage.setItem("terminalView", "cashup");
        localStorage.setItem("terminal_shop_id", "s1");
        mount();
        fireEvent.click(screen.getByLabelText("Log out"));
        expect(localStorage.getItem("terminalView")).toBeNull();
        expect(localStorage.getItem("terminal_shop_id")).toBe("s1");
    });

    it("also works from inside the navigation", () => {
        mount();
        openMenu();
        fireEvent.click(within(screen.getByRole("dialog")).getByText("Log out"));
        expect(submitted.length).toBe(1);
    });

    it("asks first when a screen says something would be lost, and only logs out if confirmed", () => {
        const Screen = () => {
            const { setLogoutGuard } = useShell();
            useEffect(() => {
                setLogoutGuard(() => "You have 2 items that have not been placed.");
            }, [setLogoutGuard]);
            return <div>SCREEN</div>;
        };
        mount({}, <Screen />);
        fireEvent.click(screen.getByLabelText("Log out"));
        const alert = screen.getByRole("alertdialog");
        expect(within(alert).getByText(/2 items that have not been placed/)).toBeTruthy();
        expect(submitted.length).toBe(0);

        fireEvent.click(within(alert).getByText("Stay"));
        expect(screen.queryByRole("alertdialog")).toBeNull();
        expect(submitted.length).toBe(0);

        fireEvent.click(screen.getByLabelText("Log out"));
        fireEvent.click(within(screen.getByRole("alertdialog")).getByText("Log out"));
        expect(submitted.length).toBe(1);
    });

    it("does not ask when the screen has nothing to lose", () => {
        const Screen = () => {
            const { setLogoutGuard } = useShell();
            useEffect(() => { setLogoutGuard(() => null); }, [setLogoutGuard]);
            return <div>SCREEN</div>;
        };
        mount({}, <Screen />);
        fireEvent.click(screen.getByLabelText("Log out"));
        expect(screen.queryByRole("alertdialog")).toBeNull();
        expect(submitted.length).toBe(1);
    });
});
