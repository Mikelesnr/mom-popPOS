import React, { useState, useEffect, useRef } from "react";
import { usePage } from "@inertiajs/react";
import { ChevronUp, ChevronDown, Table2 } from "lucide-react";
import { NumericKeypad } from "@/Components/Shared/NumericKeypad";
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
import { ScanLine } from "lucide-react";
import BottleOptionModal from "./Partials/BottleOptionModal";
import CameraScanner, { preloadCameraScanner } from "@/Components/Shared/CameraScanner";
import useBarcodeScanner from "@/Hooks/useBarcodeScanner";
import { findByBarcode } from "@/Utils/barcode";
import { BillTemplate } from "./BillTemplate";
import { useDeviceSync } from "@/Components/Devices/DeviceSyncProvider";
import { withSyncLock } from "@/Utils/syncLock";
import { taxNote } from "@/Utils/receipt";
import { useReactToPrint } from "react-to-print";

export default function TerminalPointOfSale() {
    const { auth } = usePage().props;
    const shopId = auth.user.shop_id;
    const [showTables, setShowTables] = useState(false);
    const [activeTable, setActiveTable] = useState(null);
    // Phones: is the ticket sheet expanded? Quantity for the next product tapped
    // (one-shot: it goes back to 1 after one product), and the keypad to set it.
    const [ticketOpen, setTicketOpen] = useState(false);
    const [pendingQty, setPendingQty] = useState(1);
    const [qtyOpen, setQtyOpen] = useState(false);
    const [cameraOpen, setCameraOpen] = useState(false);
    const [scannedBottle, setScannedBottle] = useState(null);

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


    const cartTotal = cart.reduce(
        (sum, item) => sum + (parseFloat(item.subtotal) || 0),
        0,
    );

    const { printBill, isKitchenCategory, isBarCategory, shopName, shopSettings } = useDeviceSync();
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
        setTicketOpen(true);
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

            localStorage.setItem("terminal_last_sync", new Date().toISOString());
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

    const addToCart = (product, metadata, quantity = 1, { merge = false } = {}) => {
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
            // Scanning the same item again adds to its line, unless that line
            // has already been placed on a table.
            const same = merge && currentCart.find(
                (i) => i.product_id === product.id && !i.placed && i.metadata?.type === metadata.type,
            );
            if (same) {
                return currentCart.map((i) =>
                    i === same
                        ? {
                              ...i,
                              quantity: Number(i.quantity) + quantity,
                              subtotal: i.unit_price * (Number(i.quantity) + quantity),
                          }
                        : i,
                );
            }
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
        setPendingQty(1);
    };

    // A scan behaves like a tap: it uses the Qty multiplier, and products sold
    // in sizes still ask which size.
    const handleScan = (code) => {
        const product = findByBarcode(categories, code);
        if (!product) {
            toast.error(`No product has barcode ${code}`);
            return;
        }
        if (product.bottle_specs) {
            setScannedBottle(product);
            return;
        }
        addToCart(product, { type: "unit" }, pendingQty, { merge: true });
        toast.success(`${pendingQty} × ${product.name}`, { id: "scan" });
    };

    useBarcodeScanner(handleScan, !qtyOpen && !showTables && !scannedBottle);

    // Load the camera reader while we are online, so it is there offline.
    useEffect(() => {
        preloadCameraScanner();
    }, []);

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

    const isWide = useIsWide();
    const isLight = terminalTheme === "light";
    const itemCount = cart.reduce((n, i) => n + (Number(i.quantity) || 0), 0);
    const surface = isLight ? "bg-stone-100" : "bg-slate-950";
    const panel = isLight ? "bg-white" : "bg-slate-900";
    const ink = isLight ? "text-stone-900" : "text-slate-100";

    const onPrintTicket = () => {
        if (printBillRemote()) return;
        const printMetadata = {
            date: new Date().toLocaleDateString(),
            staffName: auth.user.name,
            customerName: activeTable?.customer_name || "Walk-in",
        };
        setPrintTarget(
            activeTable
                ? { type: "table", ...printMetadata }
                : { type: "cart", ...printMetadata },
        );
        setTimeout(() => {
            if (printRef.current) printReceipt();
        }, 100);
    };

    const productArea = (
        <>
            <div className="flex min-w-0 items-center gap-2">
                <div className="min-w-0 flex-1">
                    <SearchAndTabs
                        categories={categories}
                        activeCategory={activeCategory}
                        setActiveCategory={setActiveCategory}
                        colorPalette={colorPalette}
                        refreshCatalog={performFullSync}
                        isSyncing={isSyncing}
                    />
                </div>
                <button
                    type="button"
                    onClick={() => setCameraOpen(true)}
                    aria-label="Scan with camera"
                    className="flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl bg-slate-800 text-slate-100"
                >
                    <ScanLine className="h-6 w-6" aria-hidden="true" />
                </button>
                {isWide && (
                    <QtyButton qty={pendingQty} onClick={() => setQtyOpen(true)} />
                )}
            </div>
            <ProductGrid
                filteredProducts={filteredProducts}
                addToCart={addToCart}
                activeColorClass={activeColorClass}
                quantity={pendingQty}
                onQuantityUsed={() => setPendingQty(1)}
            />
        </>
    );

    return (
        <div className="relative h-full">
            {/* ---------- Phones: products full screen, ticket as a sheet ---------- */}
            {!isWide && (
            <div className={`flex h-full flex-col overflow-hidden ${surface} font-sans antialiased`}>
                <div className={`flex min-h-0 flex-1 flex-col gap-2 p-2 ${panel}`}>
                    {productArea}
                </div>

                <div className={`flex shrink-0 flex-col rounded-t-2xl shadow-2xl ${panel} ${ticketOpen ? "h-[62dvh]" : ""}`}>
                    <button
                        type="button"
                        onClick={() => setTicketOpen((v) => !v)}
                        aria-expanded={ticketOpen}
                        className={`flex min-h-[56px] items-center justify-between gap-3 px-4 font-bold ${ink}`}
                    >
                        <span className="truncate">
                            {activeTable ? `Editing: ${activeTable.name}` : "Ticket"}
                            <span className="ml-2 text-xs font-medium opacity-70">
                                {itemCount} {itemCount === 1 ? "item" : "items"}
                            </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                            <span className="tabular-nums text-lg font-black">${cartTotal.toFixed(2)}</span>
                            {ticketOpen ? <ChevronDown className="h-5 w-5" aria-hidden="true" /> : <ChevronUp className="h-5 w-5" aria-hidden="true" />}
                        </span>
                    </button>
                    <div className={ticketOpen ? "min-h-0 flex-1 px-2 pb-2" : "hidden"}>
                        <div className="h-full overflow-hidden rounded-xl bg-white text-slate-900">
                            <TicketCart
                                cart={cart}
                                setCart={setCart}
                                auth={auth}
                                activeTable={activeTable}
                                setActiveTable={setActiveTable}
                                onPrint={onPrintTicket}
                            />
                        </div>
                    </div>
                </div>

                {/* Floating: open tables and quantity, top right, phones only */}
                <div
                    className="fixed right-3 z-40 flex gap-2"
                    style={{ top: "calc(env(safe-area-inset-top, 0px) + 0.75rem)" }}
                >
                    <QtyButton qty={pendingQty} onClick={() => setQtyOpen(true)} floating />
                    <button
                        type="button"
                        onClick={() => setShowTables(true)}
                        aria-label="View open tables"
                        className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500 text-slate-950 shadow-lg ring-1 ring-black/10 active:scale-95"
                    >
                        <Table2 className="h-6 w-6" aria-hidden="true" />
                    </button>
                </div>
            </div>
            )}

            {/* ---------- Tablets and up: side by side, same as desktop ---------- */}
            {isWide && (
            <div className={`flex h-full gap-3 overflow-hidden p-3 ${surface} rounded-xl font-sans antialiased`}>
                <div className={`flex min-h-0 w-3/4 flex-col gap-3 rounded-xl p-3 ${panel}`}>
                    {productArea}
                </div>
                <div className="flex h-full w-1/4 min-h-0 flex-col gap-3">
                    <div className="min-h-0 flex-1 overflow-hidden rounded-xl bg-white text-slate-900 shadow-lg">
                        <TicketCart
                            cart={cart}
                            setCart={setCart}
                            auth={auth}
                            activeTable={activeTable}
                            setActiveTable={setActiveTable}
                            onPrint={onPrintTicket}
                        />
                    </div>
                    <button
                        onClick={() => setShowTables(true)}
                        className="w-full shrink-0 rounded-xl bg-amber-500 py-3 font-bold text-slate-950 transition-colors duration-200 hover:bg-amber-600"
                    >
                        View My Open Tables
                    </button>
                </div>
            </div>
            )}

            {cameraOpen && (
                <CameraScanner onScan={handleScan} onClose={() => setCameraOpen(false)} />
            )}

            {scannedBottle && (
                <BottleOptionModal
                    product={scannedBottle}
                    initialQty={pendingQty}
                    onClose={() => setScannedBottle(null)}
                    onSelect={addToCart}
                />
            )}

            {/* Quantity keypad: sets how many the next product adds */}
            {qtyOpen && (
                <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4">
                    <div className="w-full max-w-xs rounded-2xl bg-white p-5 text-slate-900 shadow-2xl">
                        <h2 className="mb-3 text-center text-lg font-bold">How many?</h2>
                        <p className="mb-3 text-center text-xs text-stone-500">
                            The next product you tap adds this many. After that it goes back to one.
                        </p>
                        <NumericKeypad
                            onConfirm={(v) => {
                                setPendingQty(Math.max(1, Math.floor(Number(v) || 1)));
                                setQtyOpen(false);
                            }}
                        />
                        <button
                            type="button"
                            onClick={() => setQtyOpen(false)}
                            className="mt-3 min-h-[44px] w-full font-medium text-stone-500"
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            )}

            {/* Hidden print container: the receipt is rendered here, then printed */}
                {/* Hidden Print Container */}
                <div className="fixed -left-[9999px] top-0">
                    <div ref={printRef}>
                        {printTarget && (
                            <BillTemplate
                                taxNote={taxNote(cartTotal, shopSettings?.taxRate)}
                                shopName={shopName}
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

            <MyOpenTables
                auth={auth}
                isOpen={showTables}
                onClose={() => setShowTables(false)}
                onSelect={handleLoadTable}
            />
        </div>
    );
}


/**
 * How many the next product adds. Tap to set it on the keypad. It goes back to
 * one after one product. `floating` is the round phone version in the corner.
 */
function QtyButton({ qty, onClick, className = "", floating = false }) {
    return (
        <button
            type="button"
            onClick={onClick}
            aria-label={`Quantity ${qty}. Tap to set how many the next product adds`}
            className={`${
                floating
                    ? "h-14 w-14 rounded-2xl bg-slate-100 text-slate-950 shadow-lg ring-1 ring-black/10 active:scale-95"
                    : "min-h-[48px] min-w-[64px] rounded-xl bg-slate-800 px-3 text-slate-100 hover:bg-slate-700"
            } flex flex-col items-center justify-center ${className}`}
        >
            <span className="text-[10px] font-bold uppercase tracking-wider opacity-70">Qty</span>
            <span className="text-xl font-black leading-none">×{qty}</span>
        </button>
    );
}

/**
 * Tablet layout only when the screen is big on BOTH sides, so a phone is always
 * the phone layout, in portrait or landscape. Tablets (about 768px and up on the
 * short side) get the side by side layout. Where the browser allows it, the
 * screen is also asked to stay in portrait (installed app, on most phones).
 */
const WIDE_QUERY = "(min-width: 600px) and (min-height: 600px)";

function useIsWide() {
    const [wide, setWide] = useState(() => !!globalThis.matchMedia?.(WIDE_QUERY)?.matches);
    useEffect(() => {
        const mql = globalThis.matchMedia?.(WIDE_QUERY);
        if (!mql) return;
        const update = () => setWide(!!mql.matches);
        update();
        mql.addEventListener?.("change", update);
        return () => mql.removeEventListener?.("change", update);
    }, []);
    useEffect(() => {
        // Best effort only: browsers allow this in installed apps and fullscreen.
        globalThis.screen?.orientation?.lock?.("portrait")?.catch?.(() => {});
    }, []);
    return wide;
}
