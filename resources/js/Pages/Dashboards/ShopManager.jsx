import React, { useState, useEffect } from "react";
import StaffShell from "@/Components/Shell/StaffShell";
import TerminalPointOfSale from "@/Components/Sales/TerminalPointOfSale";
import ProductForm from "@/Components/Stock/ProductForm";
import EditProductForm from "@/Components/Stock/EditProductForm";
import AddStockWorksheet from "@/Components/Stock/AddStockWorksheet";
import WasteLogForm from "@/Components/Stock/WasteLogForm";
import StockCountWorksheet from "@/Components/Stock/StockCountWorksheet";
import Cashup from "@/Components/Cashup/Cashup";
import ExpenseManager from "@/Components/Expenses/ExpenseManager";
import AllTables from "@/Components/Sales/ALLTables";
import AuditComponent from "@/Components/Audit/AuditComponent";
import RecipesManager from "@/Components/Stock/RecipesManager";
import StaffList from "@/Components/Shop/StaffList";
import DevicesManager from "@/Components/Devices/DevicesManager";

const NAV_ITEMS = [
    { key: "pos", label: "POS Terminal" },
    { key: "tables", label: "Manage Tables" },
    { key: "stock", label: "Add Product" },
    { key: "edit", label: "Edit Product" },
    { key: "add-stock", label: "Add Stock" },
    { key: "waste-log", label: "Waste Log" },
    { key: "stock-count", label: "Stock Count" },
    { key: "cashup", label: "Cashup" },
    { key: "expense", label: "Expenses" },
    { key: "staff", label: "Staff" },
    { key: "devices", label: "Devices" },
    { key: "audit", label: "Audit" },
    { key: "recipes", label: "Recipes" },
];

export default function ShopManager({ auth }) {
    // The screen that was open is remembered, so a quick log out and back in
    // (staff switching) lands on the same place.
    const [view, setView] = useState(() => {
        return localStorage.getItem("terminalView") || "pos";
    });

    const [showRecipes, setShowRecipes] = useState(false);

    useEffect(() => {
        localStorage.setItem("terminalView", view);
    }, [view]);

    const shopId = localStorage.getItem("terminal_shop_id");

    // Recipes opens as a pop-up over the current screen instead of replacing it.
    const handleSelect = (key) => {
        if (key === "recipes") setShowRecipes(true);
        else setView(key);
    };

    return (
        <StaffShell
            items={NAV_ITEMS}
            active={view}
            onSelect={handleSelect}
            auth={auth}
            scroll={view !== "pos"}
        >
            <div className={view === "pos" ? "h-full" : "p-4 sm:p-6"}>
                {view === "pos" && <TerminalPointOfSale />}
                {view === "stock" && <ProductForm />}
                {view === "edit" && <EditProductForm />}
                {view === "add-stock" && <AddStockWorksheet />}
                {view === "waste-log" && <WasteLogForm />}
                {view === "stock-count" && <StockCountWorksheet />}
                {view === "cashup" && <Cashup />}
                {view === "expense" && <ExpenseManager />}
                {view === "tables" && <AllTables />}
                {view === "devices" && <DevicesManager />}
                {view === "audit" && <AuditComponent shopId={shopId} />}
                {view === "staff" && (
                    <StaffList
                        authRole={auth.user.role?.value ?? auth.user.role}
                        shopId={localStorage.getItem("terminal_shop_id")}
                        shopType={localStorage.getItem("terminal_shop_type")}
                    />
                )}
            </div>
            <RecipesManager open={showRecipes} onClose={() => setShowRecipes(false)} />
        </StaffShell>
    );
}
