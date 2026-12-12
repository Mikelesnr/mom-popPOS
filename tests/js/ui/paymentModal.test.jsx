import "fake-indexeddb/auto";
import React from "react";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import PaymentSelectionModal from "@/Components/Sales/PaymentSelectionModal";
import { db } from "@/Utils/db";

describe("PaymentSelectionModal", () => {
    beforeEach(async () => {
        await db.payment_methods.clear();
        await db.payment_methods.bulkPut([
            { id: "pm-cash", name: "Cash", slug: "cash" },
            { id: "pm-eco", name: "EcoCash", slug: "ecocash" },
        ]);
    });

    afterEach(() => cleanup());

    it("computes change on cash denominations and submits cash payment", async () => {
        const onSelect = vi.fn();
        const onCancel = vi.fn();

        render(<PaymentSelectionModal totalAmount={12} onSelect={onSelect} onCancel={onCancel} />);

        await waitFor(() => expect(screen.getByText("CASH")).toBeTruthy());

        // Click $20 quick denomination -> $8.00 change
        fireEvent.click(screen.getByText("$20"));
        expect(screen.getByText("$20.00")).toBeTruthy();
        expect(screen.getByText("$8.00")).toBeTruthy();

        fireEvent.click(screen.getByText("Save Sale"));
        expect(onSelect).toHaveBeenCalledWith({
            method: "cash",
            amount_tendered: 20,
            change_due: 8,
            total_paid: 12,
        });
    });

    it("disables Save Sale when tendered cash via keypad is below totalAmount", async () => {
        const onSelect = vi.fn();
        render(<PaymentSelectionModal totalAmount={25} onSelect={onSelect} onCancel={vi.fn()} />);

        await waitFor(() => expect(screen.getByText("CASH")).toBeTruthy());

        fireEvent.click(screen.getByText("Custom Amount"));
        fireEvent.click(screen.getByText("1"));
        fireEvent.click(screen.getByText("0"));
        fireEvent.click(screen.getByText("OK"));

        const saveBtn = screen.getByText("Save Sale").closest("button");
        expect(saveBtn.disabled).toBe(true);
    });

    it("switches to EcoCash and records exact total without cash drawer", async () => {
        const onSelect = vi.fn();
        render(<PaymentSelectionModal totalAmount={18.5} onSelect={onSelect} onCancel={vi.fn()} />);

        await waitFor(() => expect(screen.getByText("CASH")).toBeTruthy());

        fireEvent.click(screen.getByText("CASH"));
        fireEvent.click(screen.getByText("ECOCASH"));

        expect(screen.getByText(/Record as/)).toBeTruthy();
        fireEvent.click(screen.getByText("Save Sale"));

        expect(onSelect).toHaveBeenCalledWith({
            method: "ecocash",
            amount_tendered: 18.5,
            change_due: 0,
            total_paid: 18.5,
        });
    });
});
