import React, { useState, useEffect, useRef } from "react";
import { usePage } from "@inertiajs/react";
import { useSwipeable } from "react-swipeable";
import SearchAndTabs from "./Partials/SearchAndTabs";
import ProductGrid from "./Partials/ProductGrid";
import TicketCart from "./Partials/TicketCart";
import MyOpenTables from "./Partials/MyOpenTables";
import { handleSyncError } from "@/Utils/SyncUtils";
import {
    db,
    saveCatalogLocal,
    getCatalogLocal,
    syncOrdersToServer,
    syncTablesToServer,
    syncInventoryLocal,
} from "@/Utils/db";
import toast from "react-hot-toast";
import { BillTemplate } from "./BillTemplate";
import { useDeviceSync } from "@/Components/Devices/DeviceSyncProvider";
import { withSyncLock } from "@/Utils/syncLock";
import { useReactToPrint } from "react-to-print";

export default function TerminalPointOfSale() {
    const { auth } = usePage().props;
    const shopId = auth.user.shop_id;
    const [showTables, setShowTables] = useState(false);
    const [activeTable, setActiveTable] = useState(null);
    const [activeView, setActiveView] = useState("products");

    const [categories, setCategories] = useState([]);
    const [shotSizes, setShotSizes] = useState([]);
    const [activeCategory, setActiveCategory] = useState(null);
    const [cart, setCart] = useState([]);
    const [isSyncing, setIsSyncing] = useState(false);
    const printRef = useRef(null);
    const [printTarget, setPrintTarget] = useState(null);

    // Reactive immediate terminal_theme state
    const [terminalTheme, setTerminalTheme] = useState(() => {
        return localStorage.getItem("terminal_theme") || "dark";
    });

    // Watch for theme changes instantly via custom events, storage events, and short polling
    useEffect(() => {
        const updateTheme = () => {
            const currentTheme = localStorage.getItem("terminal_theme") || "dark";
            setTerminalTheme(currentTheme);
        };

        // 1. Listen for custom event dispatched when theme is changed in settings
        window.addEventListener("terminal-theme-changed", updateTheme);
        window.addEventListener("themeChange", updateTheme);
        window.addEventListener("storage", updateTheme);

        // 2. Poll every 300ms to catch any silent direct localStorage edits instantly
        const interval = setInterval(() => {
            const currentTheme = localStorage.getItem("terminal_theme") || "dark";
            if (currentTheme !== terminalTheme) {
                setTerminalTheme(currentTheme);
            }
        }, 300);

        return () => {
            window.removeEventListener("terminal-theme-changed", updateTheme);
            window.removeEventListener("themeChange", updateTheme);
            window.removeEventListener("storage", updateTheme);
            clearInterval(interval);
        };
    }, [terminalTheme]);

    const printReceipt = useReactToPrint({
        contentRef: printRef,
        documentTitle: "Ticket Receipt",
        onAfterPrint: () => setPrintTarget(null),
    });

    // Trigger print
    useEffect(() => {
        if (!printTarget) return;
        setTimeout(() => printReceipt(), 50);
    }, [printTarget]);

    const swipeHandlers = useSwipeable({
        onSwipedLeft: () => activeView === "products" && setActiveView("cart"),
        onSwipedRight: () => activeView === "cart" && setActiveView("products"),
        preventScrollOnSwipe: true,
    });

    const cartTotal = cart.reduce(
        (sum, item) => sum + (parseFloat(item.subtotal) || 0),
        0,
    );

    const { printBill, isKitchenCategory, isBarCategory } = useDeviceSync();
    const printBillRemote = () =>
        printBill({
            title: activeTable ? "Table Bill" : "Receipt",
            date: new Date().toLocaleDateString(),
            staff: auth.user.name,
            customer: activeTable ? activeTable.name : null,
            items: cart,
            totals: { total: cartTotal },
        });

    const colorPalette = [
        "bg-blue-600 hover:bg-blue-700 text-white",
        "bg-amber-600 hover:bg-amber-700 text-white",
        "bg-emerald-600 hover:bg-emerald-700 text-white",
        "bg-rose-600 hover:bg-rose-700 text-white",
        "bg-purple-600 hover:bg-purple-700 text-white",
        "bg-cyan-600 hover:bg-cyan-700 text-white",
        "bg-orange-600 hover:bg-orange-700 text-white font-bold",
    ];

    const refreshCatalogFromServer = async () => {
        setIsSyncing(true);
        try {
            const response = await fetch("/inventory/sync-catalog");

            if (!response.ok) throw new Error(await handleSyncError(response));

            const data = await response.json();
            await saveCatalogLocal(shopId, {
                menu: data.menu,
                shot_sizes: data.shot_sizes,
            });
            setCategories(data.menu || []);
            setShotSizes(data.shot_sizes || []);
            if (data.menu?.length > 0 && !activeCategory)
                setActiveCategory(data.menu[0].id);
        } catch (err) {
            console.error("Catalog Sync Error:", err);
            toast.error("Failed to sync catalog from server.");
        } finally {
            setIsSyncing(false);
        }
    };

    const handleLoadTable = async (table) => {
        const items = await db.order_items
            .where("orderable_id")
            .equals(table.id)
            .toArray();
        const cartItems = items.map((item) => ({
            cartItemId: item.id,
            product_id: item.product_id,
            name: item.name,
            quantity: item.quantity,
            unit_price: item.unit_price,
            subtotal: item.subtotal,
            metadata: item.metadata,
            is_kitchen: !!item.is_kitchen,
            is_bar: !!item.is_bar,
            placed: item.placed,
        }));
        setCart(cartItems);
        setActiveTable(table);
        setActiveView("cart");
    };

    const performFullSync = async () => {
        setIsSyncing(true);
        toast.dismiss();

        try {
            await withSyncLock(async () => {
                await syncOrdersToServer();
                await syncTablesToServer();
                await refreshCatalogFromServer();
                await syncInventoryLocal();
            });

            toast.success("Sync complete!");
        } catch (err) {
            console.error("Sync failed:", err);
            toast.error(err.message);
        } finally {
            setIsSyncing(false);
        }
    };

    useEffect(() => {
        const loadTerminalData = async () => {
            try {
                const localData = await getCatalogLocal(shopId);
                if (localData) {
                    setCategories(localData.menu || []);
                    setShotSizes(localData.shot_sizes || []);
                    if (localData.menu?.length > 0 && !activeCategory)
                        setActiveCategory(localData.menu[0].id);
                } else {
                    await refreshCatalogFromServer();
                }
            } catch (err) {
                console.error("IndexedDB initialization error:", err);
                toast.error("Failed to load local data.");
            }
        };
        loadTerminalData();
    }, [shopId, activeCategory]);

    const addToCart = (product, metadata, quantity = 1) => {
        const owner = categories.find((c) =>
            c.products?.some((p) => p.id === product.id),
        );
        const isKitchenItem = isKitchenCategory(owner);
        const isBarItem = isBarCategory(owner);

        setCart((currentCart) => {
            const uniqueId = Date.now();
            const cartItemId = `${product.id}-${metadata.type}-${uniqueId}`;
            const price =
                metadata.type === "bottle"
                    ? product.bottle_specs?.bottle_selling_price ||
                    product.selling_price
                    : metadata.type === "double"
                        ? product.selling_price * 2
                        : product.selling_price;
            return [
                ...currentCart,
                {
                    cartItemId,
                    product_id: product.id,
                    name: product.name,
                    quantity,
                    unit_price: parseFloat(price),
                    subtotal: parseFloat(price) * quantity,
                    metadata,
                    is_kitchen: isKitchenItem,
                    is_bar: isBarItem,
                    placed: 0,
                    orderable_id: null,
                    orderable_type: null,
                },
            ];
        });
        if (window.innerWidth < 768) setActiveView("cart");
    };

    const activeCategoryData = categories.find((c) => c.id === activeCategory);
    const filteredProducts = activeCategoryData?.products || [];
    const activeCategoryIndex = categories.findIndex(
        (c) => c.id === activeCategory,
    );
    const activeColorClass =
        colorPalette[activeCategoryIndex % colorPalette.length] ||
        "bg-gray-600 text-white";

    // Theme maps for outer container
    const outerBgMap = {
        light: "bg-slate-100 text-slate-900",
        terminal: "bg-black text-green-400 font-mono",
        retro: "bg-amber-50 text-amber-950",
        emerald: "bg-emerald-950 text-emerald-50",
        indigo: "bg-indigo-950 text-indigo-50",
        dark: "bg-slate-950 text-slate-100",
    };
    const outerThemeClass = outerBgMap[terminalTheme] || "bg-slate-950 text-slate-100";

    // Theme maps for product container card
    const innerBgMap = {
        light: "bg-white border border-slate-200 shadow-sm",
        terminal: "bg-zinc-950 border border-green-900/60",
        retro: "bg-orange-50/80 border border-amber-200",
        emerald: "bg-emerald-900/80 border border-emerald-800/60",
        indigo: "bg-indigo-900/80 border border-indigo-800/60",
        dark: "bg-slate-900 border border-slate-800/60 shadow-inner",
    };
    const innerThemeClass = innerBgMap[terminalTheme] || "bg-slate-900 shadow-inner";

    return (
        <div className={`h-full flex flex-col overflow-hidden font-sans antialiased transition-colors duration-200 ${outerThemeClass}`}>
            {/* Desktop View */}
            <div className="hidden md:flex h-full gap-3 p-3">
                <div className={`w-3/4 flex flex-col p-3 rounded-xl transition-colors duration-200 ${innerThemeClass}`}>
                    <SearchAndTabs
                        categories={categories}
                        activeCategory={activeCategory}
                        setActiveCategory={setActiveCategory}
                        colorPalette={colorPalette}
                        refreshCatalog={performFullSync}
                        isSyncing={isSyncing}
                    />
                    <ProductGrid
                        filteredProducts={filteredProducts}
                        shotSizes={shotSizes}
                        addToCart={addToCart}
                        activeColorClass={activeColorClass}
                        terminalTheme={terminalTheme}
                    />
                </div>
                <div className="w-1/4 flex flex-col gap-3 h-full">
                    <div className="flex-1 overflow-hidden rounded-xl shadow-lg bg-white text-slate-900">
                        <TicketCart
                            cart={cart}
                            setCart={setCart}
                            auth={auth}
                            activeTable={activeTable}
                            setActiveTable={setActiveTable}
                            onPrint={() => {
                                if (printBillRemote()) return;
                                const printMetadata = {
                                    date: new Date().toLocaleDateString(),
                                    staffName: auth.user.name,
                                    customerName:
                                        activeTable?.customer_name || "Walk-in",
                                };

                                setPrintTarget(
                                    activeTable
                                        ? { type: "table", ...printMetadata }
                                        : { type: "cart", ...printMetadata },
                                );

                                setTimeout(() => {
                                    if (printRef.current) printReceipt();
                                }, 100);
                            }}
                        />
                    </div>
                    <button
                        onClick={() => setShowTables(true)}
                        className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 py-3 rounded-xl font-bold transition-colors duration-200 shrink-0"
                    >
                        View My Open Tables
                    </button>
                </div>
            </div>

            {/* Mobile Swipeable View */}
            <div
                {...swipeHandlers}
                className="md:hidden flex-1 flex flex-col overflow-hidden"
            >
                <div className="flex-1 overflow-hidden">
                    {activeView === "products" ? (
                        <div className={`h-full overflow-y-auto p-2 transition-colors duration-200 ${innerThemeClass}`}>
                            <SearchAndTabs
                                categories={categories}
                                activeCategory={activeCategory}
                                setActiveCategory={setActiveCategory}
                                colorPalette={colorPalette}
                                refreshCatalog={performFullSync}
                                isSyncing={isSyncing}
                            />
                            <ProductGrid
                                filteredProducts={filteredProducts}
                                shotSizes={shotSizes}
                                addToCart={addToCart}
                                activeColorClass={activeColorClass}
                                terminalTheme={terminalTheme}
                            />
                        </div>
                    ) : (
                        /* Wrapped in flex container with padding bottom so it rolls cleanly and never overlaps shell */
                        <div className="h-full overflow-y-auto p-2 bg-white text-slate-900 flex flex-col gap-3 pb-8">
                            <div className="flex-1 min-h-[350px]">
                                <TicketCart
                                    cart={cart}
                                    setCart={setCart}
                                    auth={auth}
                                    activeTable={activeTable}
                                    setActiveTable={setActiveTable}
                                    onPrint={() => {
                                        if (printBillRemote()) return;
                                        const printMetadata = {
                                            date: new Date().toLocaleDateString(),
                                            staffName: auth.user.name,
                                            customerName:
                                                activeTable?.customer_name ||
                                                "Walk-in",
                                        };

                                        setPrintTarget(
                                            activeTable
                                                ? {
                                                    type: "table",
                                                    ...printMetadata,
                                                }
                                                : {
                                                    type: "cart",
                                                    ...printMetadata,
                                                },
                                        );

                                        setTimeout(() => {
                                            if (printRef.current) printReceipt();
                                        }, 100);
                                    }}
                                />
                            </div>

                            {/* Hidden Print Container */}
                            <div className="fixed -left-[9999px] top-0">
                                <div ref={printRef}>
                                    {printTarget && (
                                        <BillTemplate
                                            shopName="My Shop"
                                            title={
                                                printTarget.type === "table"
                                                    ? "Table Bill"
                                                    : "Receipt"
                                            }
                                            date={new Date().toLocaleDateString()}
                                            staff={auth.user.name}
                                            customer={
                                                printTarget.type === "table"
                                                    ? activeTable?.name
                                                    : null
                                            }
                                            items={cart}
                                            totals={{ total: cartTotal }}
                                        />
                                    )}
                                </div>
                            </div>

                            <button
                                onClick={() => setShowTables(true)}
                                className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 py-4 rounded-xl font-bold transition-colors duration-200 shrink-0"
                            >
                                View Open Tables
                            </button>
                        </div>
                    )}
                </div>
            </div>

            <MyOpenTables
                auth={auth}
                isOpen={showTables}
                onClose={() => setShowTables(false)}
                onSelect={handleLoadTable}
            />
        </div>
    );
}
