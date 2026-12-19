import React, { useState, useEffect } from "react";
import StaffShell from "@/Components/Shell/StaffShell";
import TerminalPointOfSale from "@/Components/Sales/TerminalPointOfSale";
import StockCountWorksheet from "@/Components/Stock/StockCountWorksheet";

// The screens a cashier, bartender or waiter can open.
const NAV_ITEMS = [
    { key: "pos", label: "POS Terminal" },
    { key: "stock", label: "Stock Count" },
];

export default function Cashier({ auth }) {
    // The screen that was open is remembered, so a quick log out and back in
    // (staff switching) lands on the same place.
    const [view, setView] = useState(() => {
        return localStorage.getItem("terminalView") || "pos";
    });

    useEffect(() => {
        localStorage.setItem("terminalView", view);
    }, [view]);

    return (
        <StaffShell
            items={NAV_ITEMS}
            active={view}
            onSelect={setView}
            auth={auth}
            scroll={view !== "pos"}
        >
            <div className={view === "pos" ? "h-full" : "p-4 sm:p-6"}>
                {view === "pos" && <TerminalPointOfSale />}
                {view === "stock" && <StockCountWorksheet />}
            </div>
        </StaffShell>
    );
}
