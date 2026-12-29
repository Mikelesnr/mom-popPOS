import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import {
    Menu,
    X,
    LogOut,
    Sun,
    Moon,
    ShoppingBag,
    PackagePlus,
    Pencil,
    Boxes,
    Trash2,
    ClipboardList,
    Receipt,
    Table2,
    Wallet,
    Users,
    BookOpen,
    ShieldCheck,
    MonitorSmartphone,
    LayoutGrid,
} from "lucide-react";
import { useTheme } from "./ThemeProvider";

// A small icon for each screen. Anything not listed gets a plain grid icon.
const ICONS = {
    pos: ShoppingBag,
    stock: PackagePlus,
    edit: Pencil,
    "add-stock": Boxes,
    "waste-log": Trash2,
    "stock-count": ClipboardList,
    cashup: Receipt,
    tables: Table2,
    expense: Wallet,
    staff: Users,
    recipes: BookOpen,
    audit: ShieldCheck,
    devices: MonitorSmartphone,
};

const ShellContext = createContext({
    openMenu: () => {},
    closeMenu: () => {},
    setLogoutGuard: () => {},
});

/** For screens inside the shell: open the menu, or guard logging out. */
export const useShell = () => useContext(ShellContext);

const roleLabel = (role) => String(role?.value ?? role ?? "").replace(/_/g, " ");

/**
 * The frame every staff screen sits in. It replaces the old header and drop-down
 * navigation, so nothing at the top takes space while selling:
 *
 *  - the screen fills the display and does not scroll or bounce as a page
 *  - a small floating menu button opens a full-screen navigation
 *  - a separate floating log out button is always in reach, so staff can switch
 *    quickly without opening the menu
 *  - the light / dark theme switch lives in the navigation
 *
 * Props: items [{ key, label }], active (a key), onSelect(key), auth, children.
 * scroll: whether the content area scrolls (forms do, the till does not).
 * reserveTop: leave room for the floating buttons (the till places its own).
 */
export default function StaffShell({
    items = [],
    active,
    onSelect = () => {},
    auth,
    children,
    scroll = true,
    reserveTop = true,
}) {
    const { theme, setTheme } = useTheme();
    const [open, setOpen] = useState(false);
    const [confirm, setConfirm] = useState(null); // message when logging out would lose something
    const [now, setNow] = useState(() => new Date());
    const guardRef = useRef(null);
    const formRef = useRef(null);
    const closeRef = useRef(null);

    // Fill the screen and stop the page itself from scrolling or bouncing.
    useEffect(() => {
        const root = document.documentElement;
        root.classList.add("app-locked");
        return () => root.classList.remove("app-locked");
    }, []);

    // Escape closes whichever layer is open.
    useEffect(() => {
        if (!open && !confirm) return;
        const onKey = (e) => {
            if (e.key !== "Escape") return;
            if (confirm) setConfirm(null);
            else setOpen(false);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [open, confirm]);

    // A live clock while the menu is open, and focus on its close button.
    useEffect(() => {
        if (!open) return;
        setNow(new Date());
        closeRef.current?.focus();
        const t = setInterval(() => setNow(new Date()), 30_000);
        return () => clearInterval(t);
    }, [open]);

    const select = (key) => {
        setOpen(false);
        onSelect(key);
    };

    // Logging out works exactly as it did from the old drop-down: a normal form
    // post to the logout route, after forgetting which screen was open.
    const submitLogout = () => {
        try {
            localStorage.removeItem("terminalView");
        } catch {
            /* private mode */
        }
        formRef.current?.submit();
    };

    const requestLogout = () => {
        const message = guardRef.current?.();
        if (message) setConfirm(message);
        else submitLogout();
    };

    const ctx = useMemo(
        () => ({
            openMenu: () => setOpen(true),
            closeMenu: () => setOpen(false),
            // A screen can say "logging out now would lose something" by
            // returning a message from this function (or null when it is safe).
            setLogoutGuard: (fn) => {
                guardRef.current = fn;
            },
        }),
        [],
    );

    const shopName = (() => {
        try {
            return localStorage.getItem("terminal_shop_name") || "";
        } catch {
            return "";
        }
    })();
    const logoutAction = typeof route === "function" ? route("logout") : "/logout";

    const floating =
        "flex h-11 w-11 items-center justify-center rounded-full shadow-lg ring-1 ring-black/10 active:scale-95 transition-transform";

    return (
        <ShellContext.Provider value={ctx}>
            <div className="fixed inset-0 flex flex-col overflow-hidden bg-stone-50 text-stone-900 dark:bg-slate-950 dark:text-slate-100">
                <main
                    className={`min-h-0 flex-1 ${
                        scroll ? "overflow-y-auto overscroll-contain" : "overflow-hidden"
                    } ${reserveTop ? "pt-16" : ""}`}
                >
                    {children}
                </main>

                {/* Always in reach, in the corner */}
                <div
                    className="fixed left-3 z-40 flex gap-2"
                    style={{ top: "calc(env(safe-area-inset-top, 0px) + 0.75rem)" }}
                >
                    <button
                        type="button"
                        onClick={() => setOpen(true)}
                        aria-label="Open navigation"
                        aria-expanded={open}
                        className={`${floating} bg-[#14352E] text-white dark:bg-emerald-600`}
                    >
                        <Menu className="h-5 w-5" aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        onClick={requestLogout}
                        aria-label="Log out"
                        className={`${floating} bg-white text-red-600 dark:bg-slate-800 dark:text-red-400`}
                    >
                        <LogOut className="h-5 w-5" aria-hidden="true" />
                    </button>
                </div>

                {/* Full-screen navigation: fits the screen, never scrolls */}
                {open && (
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-label="Navigation"
                        className="fixed inset-0 z-[60] bg-stone-50/95 backdrop-blur-md dark:bg-slate-950/95"
                        style={{
                            paddingTop: "env(safe-area-inset-top, 0px)",
                            paddingBottom: "env(safe-area-inset-bottom, 0px)",
                        }}
                    >
                        <div className="mx-auto flex h-full w-full max-w-3xl flex-col gap-3 p-4">
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    {shopName && (
                                        <p className="truncate text-xs font-semibold uppercase tracking-widest text-stone-500 dark:text-slate-400">
                                            {shopName}
                                        </p>
                                    )}
                                    <p className="truncate text-xl font-bold">
                                        {auth?.user?.name}
                                    </p>
                                    <p className="truncate text-xs capitalize text-stone-500 dark:text-slate-400">
                                        {roleLabel(auth?.user?.role)}
                                        {" · "}
                                        {now.toLocaleDateString(undefined, {
                                            weekday: "short",
                                            day: "numeric",
                                            month: "short",
                                        })}{" "}
                                        {now.toLocaleTimeString([], {
                                            hour: "2-digit",
                                            minute: "2-digit",
                                        })}
                                    </p>
                                </div>
                                <button
                                    ref={closeRef}
                                    type="button"
                                    onClick={() => setOpen(false)}
                                    aria-label="Close navigation"
                                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-stone-200 text-stone-700 dark:bg-slate-800 dark:text-slate-200"
                                >
                                    <X className="h-5 w-5" aria-hidden="true" />
                                </button>
                            </div>

                            {/* Rows share the height equally, so any number of
                                items fits without scrolling */}
                            <nav className="min-h-0 flex-1" aria-label="Screens">
                                <div className="grid h-full auto-rows-fr grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                                    {items.map((item) => {
                                        const Icon = ICONS[item.key] || LayoutGrid;
                                        const on = item.key === active;
                                        return (
                                            <button
                                                key={item.key}
                                                type="button"
                                                onClick={() => select(item.key)}
                                                aria-current={on ? "page" : undefined}
                                                className={`flex min-h-0 flex-col items-center justify-center gap-2 rounded-2xl px-2 text-center text-sm font-semibold leading-tight transition-colors active:scale-[0.98] ${
                                                    on
                                                        ? "bg-[#14352E] text-white shadow-md dark:bg-emerald-600"
                                                        : "bg-white text-stone-800 shadow-sm ring-1 ring-stone-200 hover:bg-stone-100 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700 dark:hover:bg-slate-700"
                                                }`}
                                            >
                                                <Icon className="h-6 w-6 shrink-0" aria-hidden="true" />
                                                <span className="line-clamp-2">{item.label}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </nav>

                            <div className="flex items-center justify-between gap-3">
                                <div
                                    className="grid grid-cols-2 gap-1 rounded-xl bg-stone-200 p-1 dark:bg-slate-800"
                                    role="group"
                                    aria-label="Theme"
                                >
                                    {[
                                        { value: "light", label: "Light", Icon: Sun },
                                        { value: "dark", label: "Dark", Icon: Moon },
                                    ].map(({ value, label, Icon }) => (
                                        <button
                                            key={value}
                                            type="button"
                                            onClick={() => setTheme(value)}
                                            aria-pressed={theme === value}
                                            className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 text-sm font-semibold ${
                                                theme === value
                                                    ? "bg-white text-stone-900 shadow dark:bg-slate-600 dark:text-white"
                                                    : "text-stone-600 dark:text-slate-300"
                                            }`}
                                        >
                                            <Icon className="h-4 w-4" aria-hidden="true" />
                                            {label}
                                        </button>
                                    ))}
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setOpen(false);
                                        requestLogout();
                                    }}
                                    className="flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-red-600 dark:text-red-400"
                                >
                                    <LogOut className="h-4 w-4" aria-hidden="true" />
                                    Log out
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Only shown when logging out now would lose something */}
                {confirm && (
                    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4">
                        <div
                            role="alertdialog"
                            aria-label="Log out?"
                            className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl dark:bg-slate-900"
                        >
                            <h2 className="text-lg font-bold">Log out?</h2>
                            <p className="mt-1 text-sm text-stone-600 dark:text-slate-300">
                                {confirm}
                            </p>
                            <div className="mt-4 grid grid-cols-2 gap-2">
                                <button
                                    type="button"
                                    onClick={() => setConfirm(null)}
                                    className="min-h-[44px] rounded-xl bg-stone-200 font-semibold text-stone-800 dark:bg-slate-800 dark:text-slate-100"
                                >
                                    Stay
                                </button>
                                <button
                                    type="button"
                                    onClick={submitLogout}
                                    className="min-h-[44px] rounded-xl bg-red-600 font-semibold text-white"
                                >
                                    Log out
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* The logout route takes a normal form post, as before */}
                <form ref={formRef} method="post" action={logoutAction} hidden />
            </div>
        </ShellContext.Provider>
    );
}
