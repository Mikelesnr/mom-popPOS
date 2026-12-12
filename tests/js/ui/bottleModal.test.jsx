import React from "react";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { describe, it, expect, afterEach, vi } from "vitest";
import BottleOptionModal from "@/Components/Sales/Partials/BottleOptionModal";

describe("BottleOptionModal", () => {
    afterEach(() => cleanup());

    it("lets staff pick shot/double/bottle and enter a quantity before confirming", () => {
        const product = { id: "p-gin", name: "Tanqueray" };
        const onClose = vi.fn();
        const onSelect = vi.fn();

        render(<BottleOptionModal product={product} onClose={onClose} onSelect={onSelect} />);

        expect(screen.getByText("Tanqueray")).toBeTruthy();

        // Select Double and enter 2 via keypad
        fireEvent.click(screen.getByText("Double"));
        fireEvent.click(screen.getByText("2"));
        expect(screen.getByPlaceholderText("Qty").value).toBe("2");

        // Clear and enter 3 under Bottle
        fireEvent.click(screen.getByText("C"));
        expect(screen.getByPlaceholderText("Qty").value).toBe("");

        fireEvent.click(screen.getByText("Bottle"));
        fireEvent.click(screen.getByText("3"));

        // Confirm
        fireEvent.click(screen.getByText("OK"));
        expect(onSelect).toHaveBeenCalledWith(product, { type: "bottle" }, 3);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("does nothing if OK is pressed with empty quantity", () => {
        const onSelect = vi.fn();
        render(<BottleOptionModal product={{ id: "p1", name: "Rum" }} onClose={vi.fn()} onSelect={onSelect} />);

        fireEvent.click(screen.getByText("OK"));
        expect(onSelect).not.toHaveBeenCalled();
    });
});
