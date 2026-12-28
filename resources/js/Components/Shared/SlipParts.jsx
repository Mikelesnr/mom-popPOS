// Shared top and bottom of every printed slip (bill, receipt, cashup, kitchen and
// bar tickets), so they all look the same.
//
//  - The shop's own name goes at the top. If the device has not learned the name
//    yet, nothing is printed there rather than the brand name.
//  - "Mom & Pop POS" with the logo goes at the bottom of every slip.

import RecieptLogo from "../RecieptLogo";

export const BRAND_NAME = "Mom & Pop POS";

export function SlipHeader({ shopName, className = "" }) {
    if (!shopName) return null;
    return (
        <h1 className={`text-center font-bold text-xl uppercase mb-2 ${className}`}>
            {shopName}
        </h1>
    );
}

export function SlipFooter() {
    return (
        <div className="mt-8 flex flex-col items-center gap-1">
            <RecieptLogo className="h-12 w-12 text-black" />
            <p className="text-center text-xs uppercase tracking-widest">{BRAND_NAME}</p>
        </div>
    );
}
