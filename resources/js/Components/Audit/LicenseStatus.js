import axios from "axios";

const STORAGE_KEY = "terminal_paid_status";
const DETAIL_KEY = "terminal_license_detail";

/**
 * Mirrors config/license.php → expiring_soon_days. Kept here so the frontend
 * can decide "expiring soon" without a server round-trip when the cached
 * detail is available.
 */
export const EXPIRING_SOON_DAYS = 10;

/**
 * Reads the cached paid status from localStorage.
 * Fails OPEN (returns true) if the key was never set — covers first install
 * before the first login response has landed, and shops onboarded before
 * this feature existed. Flip the default to `false` if you'd rather fail closed.
 */
export function getCachedPaidStatus() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return true;
    return raw === "true";
}

/**
 * Call this right after a successful login response, alongside wherever
 * you already cache shop_id in localStorage on first pairing.
 */
export function setCachedPaidStatus(paidStatus) {
    localStorage.setItem(STORAGE_KEY, paidStatus ? "true" : "false");
}

/**
 * Full cached license snapshot: { paid_status, expires_at, days_remaining,
 * refreshed_at }. Returns null if it has never been fetched. Use this when
 * you need days_remaining (e.g. "expires in 5 days" banners).
 */
export function getCachedLicense() {
    const raw = localStorage.getItem(DETAIL_KEY);
    if (!raw) return null;
    try {
        return JSON.parse(raw);
    } catch {
        return null;
    }
}

/**
 * Pings the server for the current status and refreshes the local cache.
 * Call this on app load and on your existing sync interval — safe to call
 * offline, it just silently no-ops and keeps the last known cached value.
 */
export async function refreshPaidStatus(shopId) {
    try {
        const { data } = await axios.get("/license/status", {
            params: { shopId },
        });
        setCachedPaidStatus(data.paid_status);
        localStorage.setItem(
            DETAIL_KEY,
            JSON.stringify({
                paid_status: data.paid_status,
                expires_at: data.expires_at ?? null,
                days_remaining: data.days_remaining ?? null,
                refreshed_at: new Date().toISOString(),
            }),
        );
        return data;
    } catch (err) {
        // Offline or request failed — keep whatever's already cached
        console.warn("License status refresh failed, using cached value", err);
        return null;
    }
}