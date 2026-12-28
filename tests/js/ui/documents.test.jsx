// The setup guide and the staff cheat sheet describe what the app really does.
import React from "react";
import { render, cleanup } from "@testing-library/react";
import QuickStartGuideContent from "@/Components/documents/QuickStartGuideContent";
import StaffCheatSheetContent from "@/Components/documents/StaffCheatSheetContent";

afterEach(cleanup);

const text = (node) => render(node).container.textContent;

describe("Quick Start guide", () => {
    const t = text(<QuickStartGuideContent />);

    it("covers the five roles that exist today", () => {
        for (const role of ["Owner", "Shop Manager", "Manager", "Cashier", "Bartender", "Waiter", "Staff"]) {
            expect(t).toContain(role);
        }
    });

    it("describes the device, kitchen, bar and receipt features", () => {
        for (const phrase of [
            "This is the kitchen device",
            "This is the bar device",
            "A printer is connected to this device",
            "automatic receipts",
            "Reset Terminal",
            "every 30 minutes",
            "move items between open tables",
        ]) {
            expect(t).toContain(phrase);
        }
    });

    it("has four pages with the page count in each footer", () => {
        expect(t).toContain("Page 1 of 4");
        expect(t).toContain("Page 4 of 4");
    });

    it("uses no dashes", () => {
        expect(t).not.toMatch(/[—–]/);
    });
});

describe("staff cheat sheet", () => {
    const t = text(<StaffCheatSheetContent />);

    it("says sync is automatic every 30 minutes, and still press Sync before clocking off", () => {
        expect(t).toContain("every 30 minutes");
        expect(t).toContain("Still press Sync before you clock off");
        expect(t).not.toContain("Press SYNC before you clock off.");
    });

    it("explains the things staff now do on the till", () => {
        for (const phrase of ["One tap on a product adds one", "Qty", "menu button", "Log out", "bar", "Reset Terminal", "move the items"]) {
            expect(t).toContain(phrase);
        }
    });

    it("says where the controls are on a phone and on a tablet", () => {
        for (const phrase of ["Phone (narrower than a tablet)", "top right", "table icon", "bar at the bottom", "right end of the category tabs", "under the ticket"]) {
            expect(t).toContain(phrase);
        }
    });

    it("explains each button on the till and in table management", () => {
        for (const phrase of ["Fast Sale", "Open Table", "Update Table", "Close Table", "Save Sale", "Quick Pay", "Exact Amount", "Custom Amount", "Transfer Table", "Move Items", "Defer Table", "Void Table"]) {
            expect(t).toContain(phrase);
        }
    });

    it("uses no dashes", () => {
        expect(t).not.toMatch(/[—–]/);
    });
});
