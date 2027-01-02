/**
 * Find the product with this barcode in the cached menu. Works offline.
 * A 12 digit UPC and its 13 digit form with a leading 0 are the same item.
 */
export function findByBarcode(categories, code) {
    const normalise = (v) => String(v ?? "").trim().replace(/^0(?=\d{12}$)/, "");
    const wanted = normalise(code);
    if (!wanted) return null;
    for (const category of categories || []) {
        const match = category.products?.find((p) => normalise(p.barcode) === wanted);
        if (match) return match;
    }
    return null;
}

/**
 * USB and Bluetooth scanners type like a very fast keyboard and end with Enter.
 * Feed every keydown in; returns the code when a scan finishes, otherwise null.
 */
export function createScanReader({ maxGapMs = 80, minLength = 4 } = {}) {
    let buffer = "";
    let last = 0;
    return (key, time) => {
        if (time - last > maxGapMs) buffer = "";
        last = time;
        if (key === "Enter") {
            const code = buffer;
            buffer = "";
            return code.length >= minLength ? code : null;
        }
        if (key.length === 1) buffer += key;
        return null;
    };
}
