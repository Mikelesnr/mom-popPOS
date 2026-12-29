// Every printed slip has the shop's own name at the top and "Mom & Pop POS" at the
// bottom, and never the brand name where the shop name should be.

import React from "react";
import fs from "fs";
import path from "path";
import { render, cleanup } from "@testing-library/react";
import { BillTemplate } from "@/Components/Sales/BillTemplate";
import { ReceiptTemplate } from "@/Components/Shared/ReceiptTemplate";
import { KitchenTicket } from "@/Components/Sales/KitchenTicket";

const items = [{ quantity: 2, name: "Castle Lager", subtotal: 5.2, metadata: { type: "unit" } }];
const slips = {
    "bill": (shopName) => <BillTemplate shopName={shopName} title="Receipt" date="13/07/2026" staff="Tendai" items={items} totals={{ total: 5.2 }} />,
    "receipt": (shopName) => <ReceiptTemplate shopName={shopName} title="Receipt" date="13/07/2026" staff="Tendai" items={items} totals={{ total: 5.2 }} />,
    "kitchen": (shopName) => <KitchenTicket shopName={shopName} tableName="Patio 2" staff="Tendai" time="19:42" items={items} />,
};

afterEach(cleanup);

describe.each(Object.keys(slips))("%s slip", (name) => {
    it("prints the shop's name at the top", () => {
        const { container } = render(slips[name]("Harare Central"));
        const text = container.textContent;
        expect(text.indexOf("Harare Central")).toBeGreaterThanOrEqual(0);
        expect(text.indexOf("Harare Central")).toBeLessThan(text.indexOf("Castle Lager"));
    });

    it("prints Mom & Pop POS at the bottom", () => {
        const { container } = render(slips[name]("Harare Central"));
        const text = container.textContent;
        expect(text).toContain("Mom & Pop POS");
        expect(text.lastIndexOf("Mom & Pop POS")).toBeGreaterThan(text.indexOf("Castle Lager"));
    });

    it("never puts the brand where the shop name goes", () => {
        const { container } = render(slips[name](""));
        const text = container.textContent;
        expect(text.startsWith("Mom & Pop POS")).toBe(false);
        expect(container.querySelector("h1")).toBeNull(); // no name, so no heading
        expect(text).toContain("Mom & Pop POS"); // the footer still shows
    });
});

describe("no slip uses a made-up shop name", () => {
    const root = path.resolve(__dirname, "../../../resources/js");
    const read = (p) => fs.readFileSync(path.join(root, p), "utf8");

    it("the till does not print 'My Shop'", () => {
        expect(read("Components/Sales/TerminalPointOfSale.jsx")).not.toContain("My Shop");
    });

    it("the device layer does not fall back to the brand as the shop name", () => {
        expect(read("Components/Devices/DeviceSyncProvider.jsx")).not.toContain('"Mom&Pop POS"');
    });
});
