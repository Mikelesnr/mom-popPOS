import { describe, it, expect } from "vitest";
import {
    money,
    qty,
    formatShiftDate,
    groupItems,
    PAYMENT_METHODS,
    BLIND_FIELDS,
} from "../../../resources/js/Components/Cashup/helpers";

describe("Cashup helpers", () => {
    it("formats currency values safely", () => {
        expect(money(12.5)).toBe("$12.50");
        expect(money("0")).toBe("$0.00");
        expect(money(null)).toBe("$0.00");
    });

    it("formats quantities cleanly without trailing decimal zeros", () => {
        expect(qty("2.000")).toBe("2");
        expect(qty("1.500")).toBe("1.5");
        expect(qty("0.250")).toBe("0.25");
        expect(qty(null)).toBe("0");
    });

    it("formats shift dates and returns em-dash for invalid inputs", () => {
        expect(formatShiftDate(null)).toBe("—");
        expect(formatShiftDate("not-a-date")).toBe("—");
        expect(formatShiftDate("2026-07-15T10:00:00Z")).toContain("2026");
    });

    it("groups items by product_id and metadata, sums totals, and sorts alphabetically", () => {
        const grouped = groupItems([
            { product_id: "p2", metadata: "unit", name: "Zambezi", unit_price: "2.50", quantity: "1.000", subtotal: "2.50" },
            { product_id: "p1", metadata: "shot", name: "Gin", unit_price: "3.00", quantity: "2.000", subtotal: "6.00" },
            { product_id: "p1", metadata: "double", name: "Gin", unit_price: "5.50", quantity: "1.000", subtotal: "5.50" },
            { product_id: "p1", metadata: "shot", name: "Gin", unit_price: "3.00", quantity: "1.000", subtotal: "3.00" },
        ]);

        expect(grouped).toHaveLength(3);
        expect(grouped.map((g) => g.id)).toEqual(["p1__shot", "p1__double", "p2__unit"]);
        expect(grouped[0].quantity).toBe(3);
        expect(grouped[0].subtotal).toBe(9);
    });

    it("exports canonical payment methods and blind fields", () => {
        expect(PAYMENT_METHODS).toContain("cash");
        expect(PAYMENT_METHODS).toContain("ecocash");
        expect(BLIND_FIELDS.length).toBeGreaterThan(0);
    });
});
