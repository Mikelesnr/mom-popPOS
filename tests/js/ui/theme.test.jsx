// Light / dark theme: follows the device until someone chooses, then remembers.

import React from "react";
import { render, screen, fireEvent, cleanup, act } from "@testing-library/react";
import { ThemeProvider, useTheme } from "@/Components/Shell/ThemeProvider";

const Probe = () => {
    const { theme, setTheme, toggleTheme } = useTheme();
    return (
        <div>
            <span data-testid="theme">{theme}</span>
            <button onClick={() => setTheme("dark")}>dark</button>
            <button onClick={() => setTheme("light")}>light</button>
            <button onClick={() => setTheme("purple")}>invalid</button>
            <button onClick={toggleTheme}>toggle</button>
        </div>
    );
};

const systemIsDark = (dark) => {
    window.matchMedia = vi.fn((q) => ({ matches: dark && q.includes("dark"), media: q, addEventListener() {}, removeEventListener() {} }));
};

beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove("dark");
    document.documentElement.style.colorScheme = "";
});
afterEach(cleanup);

describe("ThemeProvider", () => {
    it("follows a dark device until someone chooses", () => {
        systemIsDark(true);
        render(<ThemeProvider><Probe /></ThemeProvider>);
        expect(screen.getByTestId("theme").textContent).toBe("dark");
        expect(document.documentElement.classList.contains("dark")).toBe(true);
        expect(localStorage.getItem("terminal_theme")).toBeNull(); // not saved: nobody chose
    });

    it("follows a light device", () => {
        systemIsDark(false);
        render(<ThemeProvider><Probe /></ThemeProvider>);
        expect(screen.getByTestId("theme").textContent).toBe("light");
        expect(document.documentElement.classList.contains("dark")).toBe(false);
    });

    it("a saved choice beats the device", () => {
        systemIsDark(true);
        localStorage.setItem("terminal_theme", "light");
        render(<ThemeProvider><Probe /></ThemeProvider>);
        expect(screen.getByTestId("theme").textContent).toBe("light");
        expect(document.documentElement.classList.contains("dark")).toBe(false);
    });

    it("choosing a theme switches the page, tells the browser, and is remembered", () => {
        systemIsDark(false);
        render(<ThemeProvider><Probe /></ThemeProvider>);
        fireEvent.click(screen.getByText("dark"));
        expect(screen.getByTestId("theme").textContent).toBe("dark");
        expect(document.documentElement.classList.contains("dark")).toBe(true);
        expect(document.documentElement.style.colorScheme).toBe("dark");
        expect(localStorage.getItem("terminal_theme")).toBe("dark");

        fireEvent.click(screen.getByText("light"));
        expect(document.documentElement.classList.contains("dark")).toBe(false);
        expect(document.documentElement.style.colorScheme).toBe("light");
        expect(localStorage.getItem("terminal_theme")).toBe("light");
    });

    it("toggle flips it", () => {
        systemIsDark(false);
        render(<ThemeProvider><Probe /></ThemeProvider>);
        fireEvent.click(screen.getByText("toggle"));
        expect(screen.getByTestId("theme").textContent).toBe("dark");
        fireEvent.click(screen.getByText("toggle"));
        expect(screen.getByTestId("theme").textContent).toBe("light");
    });

    it("ignores a value that is not a theme", () => {
        systemIsDark(false);
        render(<ThemeProvider><Probe /></ThemeProvider>);
        fireEvent.click(screen.getByText("invalid"));
        expect(screen.getByTestId("theme").textContent).toBe("light");
        expect(localStorage.getItem("terminal_theme")).toBeNull();
    });

    it("still works when the browser will not let it save (private mode)", () => {
        systemIsDark(false);
        const orig = Storage.prototype.setItem;
        Storage.prototype.setItem = () => { throw new Error("blocked"); };
        render(<ThemeProvider><Probe /></ThemeProvider>);
        act(() => fireEvent.click(screen.getByText("dark")));
        expect(screen.getByTestId("theme").textContent).toBe("dark");
        Storage.prototype.setItem = orig;
    });
});
