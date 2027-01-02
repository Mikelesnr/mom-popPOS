// ProductGrid.jsx
//
// One tap adds the product: one of it, or the quantity chosen with the Qty button
// (see TerminalPointOfSale). Products that come in sizes (shot, double, bottle)
// still open the size choice first.
import React, { useState } from "react";
import BottleOptionModal from "@/Components/Sales/Partials/BottleOptionModal";

export default function ProductGrid({
    filteredProducts,
    addToCart,
    activeColorClass,
    quantity = 1,
    onQuantityUsed = () => {},
}) {
    const [selectedProduct, setSelectedProduct] = useState(null);
    const [isModalOpen, setIsModalOpen] = useState(false);

    const handleProductClick = (product) => {
        if (product.bottle_specs) {
            setSelectedProduct(product);
            setIsModalOpen(true);
            return;
        }
        addToCart(product, { type: "unit" }, quantity);
        onQuantityUsed();
    };

    return (
        <>
            {/* Tiles scale with the screen: small but comfortable on a phone,
                larger on tablets and desktops. Never smaller than 64px. */}
            <div className="grid min-h-0 flex-1 content-start select-none grid-cols-3 gap-1.5 overflow-y-auto p-1 sm:grid-cols-4 sm:gap-2 md:grid-cols-4 xl:grid-cols-6">
                {filteredProducts.map((product) => (
                    <button
                        key={product.id}
                        type="button"
                        onClick={() => handleProductClick(product)}
                        className={`flex min-h-[64px] items-center justify-center rounded-xl px-1.5 py-2 text-center text-[11px] font-bold leading-tight shadow transition-transform active:scale-95 sm:min-h-[84px] sm:text-sm lg:min-h-[96px] lg:text-base ${activeColorClass}`}
                    >
                        <span className="line-clamp-3">{product.name}</span>
                    </button>
                ))}
            </div>

            {isModalOpen && selectedProduct && (
                <BottleOptionModal
                    product={selectedProduct}
                    onClose={() => setIsModalOpen(false)}
                    initialQty={quantity}
                    onSelect={(p, meta, qty) => {
                        addToCart(p, meta, qty);
                        onQuantityUsed();
                    }}
                />
            )}
        </>
    );
}
