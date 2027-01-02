import { findByBarcode, createScanReader } from "@/Utils/barcode";

const menu = [{ products: [{ id: "p1", barcode: "0012345678905" }, { id: "p2" }] }];

const type = (read, keys, gap) => {
    let time = 1000;
    return keys.map((k) => read(k, (time += gap))).pop();
};

describe("barcode lookup", () => {
    it("matches a UPC with or without its leading zero", () => {
        expect(findByBarcode(menu, "012345678905").id).toBe("p1");
    });
    it("never matches products without a barcode", () => {
        expect(findByBarcode(menu, "")).toBeNull();
    });
});

describe("connected scanner", () => {
    it("reads a fast burst ending in Enter", () => {
        expect(type(createScanReader(), [..."6001234", "Enter"], 10)).toBe("6001234");
    });
    it("ignores typing at human speed", () => {
        expect(type(createScanReader(), [..."6001234", "Enter"], 200)).toBeNull();
    });
});
