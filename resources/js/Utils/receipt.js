/**
 * Totals block for a receipt printed after payment. The bill template prints
 * each entry as "KEY  $value", so cash shows what was handed over and the
 * change, and any other method shows how it was paid.
 */
export const paymentTotals = (total, payment) => {
    const totals = { total };
    if (!payment) return totals;

    if (payment.method === "cash") {
        totals.cash = payment.amount_tendered ?? total;
        totals.change = payment.change_due ?? 0;
    } else if (payment.method) {
        totals[payment.method] = total;
    }
    return totals;
};

/**
 * The tax line for a slip. Prices are taken to include tax, so the tax is the
 * part of the total that tax at this rate would be. Returns null when no tax
 * rate is set, so slips show no tax line.
 */
export const taxNote = (total, rate) => {
    const r = Number(rate);
    const t = Number(total);
    if (!Number.isFinite(r) || r <= 0 || !Number.isFinite(t)) return null;
    const tax = (t * r) / (100 + r);
    return `Includes tax ${r}%: $${tax.toFixed(2)}`;
};
