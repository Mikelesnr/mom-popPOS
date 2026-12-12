import { describe, it, expect, beforeEach, vi } from "vitest";
import axios from "axios";
import {
    EXPIRING_SOON_DAYS,
    getCachedPaidStatus,
    setCachedPaidStatus,
    getCachedLicense,
    refreshPaidStatus,
} from "@/Components/Audit/LicenseStatus";

vi.mock("axios", () => ({
    default: {
        get: vi.fn(),
    },
}));

describe("LicenseStatus", () => {
    beforeEach(() => {
        localStorage.clear();
        vi.clearAllMocks();
    });

    it("fails open when paid status has never been cached", () => {
        expect(EXPIRING_SOON_DAYS).toBe(10);
        expect(getCachedPaidStatus()).toBe(true);
        expect(getCachedLicense()).toBeNull();
    });

    it("stores and reads paid status from localStorage", () => {
        setCachedPaidStatus(false);
        expect(getCachedPaidStatus()).toBe(false);
        setCachedPaidStatus(true);
        expect(getCachedPaidStatus()).toBe(true);
    });

    it("refreshes license snapshot from the server and caches it", async () => {
        axios.get.mockResolvedValueOnce({
            data: { paid_status: true, expires_at: "2026-12-31", days_remaining: 19 },
        });

        const res = await refreshPaidStatus("shop-1");

        expect(axios.get).toHaveBeenCalledWith("/license/status", { params: { shopId: "shop-1" } });
        expect(res.paid_status).toBe(true);
        expect(getCachedPaidStatus()).toBe(true);
        expect(getCachedLicense()).toMatchObject({
            paid_status: true,
            expires_at: "2026-12-31",
            days_remaining: 19,
        });
    });

    it("preserves existing cached status when offline or server fails", async () => {
        setCachedPaidStatus(false);
        axios.get.mockRejectedValueOnce(new Error("Network Error"));

        const res = await refreshPaidStatus("shop-1");

        expect(res).toBeNull();
        expect(getCachedPaidStatus()).toBe(false);
    });
});
