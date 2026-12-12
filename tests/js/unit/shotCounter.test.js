import { describe, it, expect } from "vitest";
import ShotCounter from "../../../resources/js/Utils/ShotCounter";

describe("ShotCounter", () => {
    const specs = {
        is_weighable: true,
        capacity_ml: 750,
        tare_weight_g: 400,
        gross_weight_g: 1150,
    };

    it("estimates remaining shots from measured bottle weight", () => {
        expect(ShotCounter.calculateEstimatedShotsFromWeight(1150, specs, 25)).toBe(30);
        expect(ShotCounter.calculateEstimatedShotsFromWeight(775, specs, 25)).toBe(15);
        expect(ShotCounter.calculateEstimatedShotsFromWeight(350, specs, 25)).toBe(0);
    });

    it("returns null for non-weighable or invalid bottle specs", () => {
        expect(ShotCounter.calculateEstimatedShotsFromWeight(700, { ...specs, is_weighable: false }, 25)).toBeNull();
        expect(ShotCounter.calculateEstimatedShotsFromWeight(700, { ...specs, gross_weight_g: 400 }, 25)).toBeNull();
        expect(ShotCounter.calculateEstimatedShotsFromWeight(700, specs, 0)).toBeNull();
    });

    it("calculates total shots from full bottle counts and converts shots to ml", () => {
        expect(ShotCounter.calculateShotsFromFullBottles(2, specs, 25)).toBe(60);
        expect(ShotCounter.calculateShotsFromFullBottles(2, null, 25)).toBe(0);
        expect(ShotCounter.convertShotsToMl(4, 25)).toBe(100);
        expect(ShotCounter.convertShotsToMl(4, 0)).toBe(0);
    });

    it("identifies weighable bottle catalog entries", () => {
        expect(ShotCounter.isBottleProduct({ bottle_specs: { is_weighable: true } })).toBe(true);
        expect(ShotCounter.isBottleProduct({ bottle_specs: { is_weighable: false } })).toBe(false);
        expect(Boolean(ShotCounter.isBottleProduct({}))).toBe(false);
    });
});
