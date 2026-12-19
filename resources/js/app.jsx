import "../css/app.css";
import "./bootstrap";

import { createInertiaApp } from "@inertiajs/react";
import { resolvePageComponent } from "laravel-vite-plugin/inertia-helpers";
import { createRoot } from "react-dom/client";
import { Toaster } from "react-hot-toast"; // 👈 import toaster
import { ThemeProvider, useTheme } from "@/Components/Shell/ThemeProvider";

const appName = import.meta.env.VITE_APP_NAME || "Laravel";

// Messages follow the light / dark theme too.
function ThemedToaster() {
    const { theme } = useTheme();
    return (
        <Toaster
            position="top-right"
            toastOptions={
                theme === "dark"
                    ? { style: { background: "#1e293b", color: "#f1f5f9" } }
                    : undefined
            }
        />
    );
}

createInertiaApp({
    title: (title) => `${title} - ${appName}`,
    resolve: (name) =>
        resolvePageComponent(
            `./Pages/${name}.jsx`,
            import.meta.glob("./Pages/**/*.jsx"),
        ),
    setup({ el, App, props }) {
        const root = createRoot(el);

        root.render(
            <ThemeProvider>
                <App {...props} />
                <ThemedToaster />
            </ThemeProvider>,
        );
    },
    progress: {
        color: "#4B5563",
    },
});

// Register service worker for PWA
if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker
            .register("/service-worker.js")
            .then((registration) => {
                console.log("ServiceWorker registered:", registration);
            })
            .catch((error) => {
                console.error("ServiceWorker registration failed:", error);
            });
    });
}
