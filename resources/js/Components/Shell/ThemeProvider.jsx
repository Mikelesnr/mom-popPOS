import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
} from "react";

const KEY = "terminal_theme";

const systemPrefersDark = () =>
    !!globalThis.matchMedia?.("(prefers-color-scheme: dark)")?.matches;

// The saved choice wins. Until someone chooses, follow the device.
const initialTheme = () => {
    try {
        const saved = localStorage.getItem(KEY);
        if (saved === "light" || saved === "dark") return saved;
    } catch {
        /* private mode */
    }
    return systemPrefersDark() ? "dark" : "light";
};

const ThemeContext = createContext({
    theme: "light",
    setTheme: () => {},
    toggleTheme: () => {},
});

/** Light / dark theme for the whole app. The choice is kept on the device. */
export function ThemeProvider({ children }) {
    const [theme, setThemeState] = useState(initialTheme);

    useEffect(() => {
        const root = document.documentElement;
        root.classList.toggle("dark", theme === "dark");
        root.style.colorScheme = theme;
    }, [theme]);

    const setTheme = useCallback((next) => {
        if (next !== "light" && next !== "dark") return;
        try {
            localStorage.setItem(KEY, next);
        } catch {
            /* private mode: still works for this session */
        }
        setThemeState(next);
        // The till listens for this so it follows the same light / dark choice.
        window.dispatchEvent(new Event("terminal-theme-changed"));
    }, []);

    const value = useMemo(
        () => ({
            theme,
            setTheme,
            toggleTheme: () => setTheme(theme === "dark" ? "light" : "dark"),
        }),
        [theme, setTheme],
    );

    return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
