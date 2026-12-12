import { describe, it, expect } from "vitest";
import { formatUsd } from "../../../resources/js/Utils/formatter";
import { paymentTotals } from "../../../resources/js/Utils/receipt";

describe("formatter", () => {
    it("formats valid numbers as USD and falls back to $0.00", () => {
        expect(formatUsd(1250.5)).toBe("$1,250.50");
        expect(formatUsd("19.9")).toBe("$19.90");
        expect(formatUsd("abc")).toBe("$0.00");
        expect(formatUsd(undefined)).toBe("$0.00");
    });
});

describe("receipt paymentTotals", () => {
    it("builds cash totals with tendered and change", () => {
        expect(paymentTotals(12, { method: "cash", amount_tendered: 20, change_due: 8 })).toEqual({
            total: 12,
            cash: 20,
            change: 8,
        });
    });

    it("builds non-cash totals under the method slug and handles missing payment", () => {
        expect(paymentTotals(15, { method: "ecocash" })).toEqual({ total: 15, ecocash: 15 });
        expect(paymentTotals(15, null)).toEqual({ total: 15 });
    });
});
