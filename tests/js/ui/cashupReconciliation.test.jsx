import React from "react";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { describe, it, expect, afterEach, vi } from "vitest";
import { BlindReconciliationCard } from "@/Components/Cashup/BlindReconciliationCard";

describe("BlindReconciliationCard", () => {
    afterEach(() => cleanup());

    it("shows live shift totals by payment method and triggers close on confirm", () => {
        const onCloseShift = vi.fn();
        const data = {
            summary: {
                totals_by_method: { cash: 40.5, ecocash: 19.5 },
            },
        };

        render(
            <BlindReconciliationCard
                data={data}
                isOpen={true}
                isClosing={false}
                closeError={null}
                onCloseShift={onCloseShift}
            />,
        );

        expect(screen.getByText("Shift Reconciliation")).toBeTruthy();
        expect(screen.getByText("$40.50")).toBeTruthy();
        expect(screen.getByText("$19.50")).toBeTruthy();
        expect(screen.getByText("$60.00")).toBeTruthy();

        fireEvent.click(screen.getByText("Confirm & Close Shift"));
        expect(onCloseShift).toHaveBeenCalledTimes(1);
    });

    it("renders closed shift recorded payments and hides the close button", () => {
        const data = {
            shift: {
                payments: [
                    { payment_method: { name: "Cash" }, amount: 50 },
                    { payment_method: { name: "EcoCash" }, amount: 25 },
                ],
            },
        };

        render(
            <BlindReconciliationCard
                data={data}
                isOpen={false}
                isClosing={false}
                closeError={null}
                onCloseShift={vi.fn()}
            />,
        );

        expect(screen.getByText("Finalized Reconciliation")).toBeTruthy();
        expect(screen.getByText("$75.00")).toBeTruthy();
        expect(screen.queryByText("Confirm & Close Shift")).toBeNull();
    });

    it("displays close errors and disables button while closing", () => {
        render(
            <BlindReconciliationCard
                data={{ summary: { totals_by_method: { cash: 10 } } }}
                isOpen={true}
                isClosing={true}
                closeError="Shift close failed"
                onCloseShift={vi.fn()}
            />,
        );

        expect(screen.getByText("Shift close failed")).toBeTruthy();
        const btn = screen.getByText("Processing…").closest("button");
        expect(btn.disabled).toBe(true);
    });
});
