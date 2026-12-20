import React, { useState } from "react";
import BottleOptionModal from "@/Components/Sales/Partials/BottleOptionModal";
import { NumericKeypad } from "@/Components/Shared/NumericKeypad";

export default function ProductGrid({
    filteredProducts,
    shotSizes,
    addToCart,
    activeColorClass,
    terminalTheme = "dark",
}) {
    const [selectedProduct, setSelectedProduct] = useState(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isKeypadOpen, setIsKeypadOpen] = useState(false);

    const handleProductClick = (product) => {
        setSelectedProduct(product);
        if (product.bottle_specs) {
            setIsModalOpen(true);
        } else {
            setIsKeypadOpen(true);
        }
    };

    const handleUnitConfirm = (qty) => {
        if (qty > 0) {
            addToCart(selectedProduct, { type: "unit" }, qty);
        }
        setIsKeypadOpen(false);
    };

    // Calculate item specific classes per theme
    const getButtonThemeClasses = (isEven) => {
        switch (terminalTheme) {
            case "light":
                return isEven
                    ? "bg-blue-100 hover:bg-blue-200 text-blue-950 border-blue-300 active:bg-blue-300 shadow-sm"
                    : "bg-emerald-100 hover:bg-emerald-200 text-emerald-950 border-emerald-300 active:bg-emerald-300 shadow-sm";
            case "terminal":
                return isEven
                    ? "bg-black text-green-400 border-green-500/80 hover:bg-green-950/70 active:bg-green-800 font-mono"
                    : "bg-zinc-900 text-green-300 border-green-600/60 hover:bg-green-950/70 active:bg-green-800 font-mono";
            case "retro":
                return isEven
                    ? "bg-amber-100 hover:bg-amber-200 text-amber-950 border-amber-300 active:bg-amber-300"
                    : "bg-orange-100 hover:bg-orange-200 text-amber-950 border-orange-300 active:bg-orange-300";
            case "emerald":
                return isEven
                    ? "bg-emerald-800 hover:bg-emerald-700 text-emerald-100 border-emerald-500 active:bg-emerald-500"
                    : "bg-teal-800 hover:bg-teal-700 text-teal-100 border-teal-500 active:bg-teal-500";
            case "indigo":
                return isEven
                    ? "bg-indigo-800 hover:bg-indigo-700 text-indigo-100 border-indigo-500 active:bg-indigo-500"
                    : "bg-violet-800 hover:bg-violet-700 text-violet-100 border-violet-500 active:bg-violet-500";
            case "dark":
            default:
                return isEven
                    ? "bg-indigo-900 text-indigo-100 border-indigo-700 hover:bg-indigo-700 active:bg-indigo-600"
                    : "bg-emerald-900 text-emerald-100 border-emerald-700 hover:bg-emerald-700 active:bg-emerald-600";
        }
    };

    // Modal wrapper themes
    const modalThemeStyles = {
        light: {
            bg: "bg-white border border-slate-200",
            text: "text-slate-900",
            cancelBtn: "text-slate-500 hover:text-slate-700 hover:bg-slate-100",
        },
        terminal: {
            bg: "bg-zinc-950 border border-green-800/80 font-mono",
            text: "text-green-400",
            cancelBtn: "text-red-400 hover:text-red-300 hover:bg-red-950/30",
        },
        retro: {
            bg: "bg-orange-50 border border-amber-300",
            text: "text-amber-950",
            cancelBtn: "text-amber-700 hover:text-amber-900 hover:bg-amber-100",
        },
        emerald: {
            bg: "bg-emerald-900 border border-emerald-700",
            text: "text-emerald-50",
            cancelBtn: "text-emerald-300 hover:text-emerald-100 hover:bg-emerald-800/50",
        },
        indigo: {
            bg: "bg-indigo-900 border border-indigo-700",
            text: "text-indigo-50",
            cancelBtn: "text-indigo-300 hover:text-indigo-100 hover:bg-indigo-800/50",
        },
        dark: {
            bg: "bg-slate-900 border border-slate-700",
            text: "text-slate-100",
            cancelBtn: "text-slate-400 hover:text-slate-200 hover:bg-slate-800",
        },
    }[terminalTheme] || {
        bg: "bg-slate-900 border border-slate-700",
        text: "text-slate-100",
        cancelBtn: "text-slate-400 hover:text-slate-200 hover:bg-slate-800",
    };

    return (
        <>
            <div className="flex-1 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 p-3 select-none content-start">
                {filteredProducts.map((product, index) => {
                    const isEven = index % 2 === 0;

                    return (
                        <button
                            key={product.id}
                            onClick={() => handleProductClick(product)}
                            className={`h-28 p-3 rounded-2xl text-base sm:text-lg font-bold leading-snug transition-all flex flex-col items-center justify-center text-center break-words shadow-sm border-2 ${getButtonThemeClasses(isEven)}`}
                        >
                            {product.name}
                        </button>
                    );
                })}
            </div>

            {/* Bottle Option Modal for spirits */}
            {isModalOpen && (
                <BottleOptionModal
                    product={selectedProduct}
                    onClose={() => setIsModalOpen(false)}
                    onSelect={addToCart}
                />
            )}

            {/* Standard Unit Keypad Modal */}
            {isKeypadOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
                    <div className={`p-6 rounded-xl shadow-2xl w-full max-w-sm ${modalThemeStyles.bg}`}>
                        <h2 className={`font-bold text-lg mb-4 text-center ${modalThemeStyles.text}`}>
                            Quantity for {selectedProduct?.name}
                        </h2>
                        <NumericKeypad
                            onConfirm={handleUnitConfirm}
                            terminalTheme={terminalTheme}
                        />
                        <button
                            type="button"
                            onClick={() => setIsKeypadOpen(false)}
                            className={`w-full mt-3 py-2.5 text-sm font-semibold rounded-lg transition-colors ${modalThemeStyles.cancelBtn}`}
                        >
                            Cancel
                        </button>
                    </div>
                </div>
            )}
        </>
    );
}
