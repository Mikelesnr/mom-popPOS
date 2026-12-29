import React, { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { readCsrfHeaders } from "@/Sync/rtc";

const when = (iso) =>
    iso ? new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "Never";

/**
 * Managers' shop administration panel:
 *  - every device paired with the shop, online or not, with its last sync,
 *    and Deactivate / Reactivate actions
 *  - the shop's tax rate, if it has one (blank means no tax on slips)
 */
export default function ShopAdmin({ shopId, canManage, shopSettings, applyShopSettings }) {
    const [devices, setDevices] = useState(null);
    const [taxInput, setTaxInput] = useState(shopSettings?.taxRate ?? "");
    const [saving, setSaving] = useState(false);
    const [busyDeviceId, setBusyDeviceId] = useState(null);

    const load = useCallback(async () => {
        if (!shopId) return;
        try {
            const res = await fetch(`/shops/${shopId}/devices`, {
                credentials: "same-origin",
                headers: { Accept: "application/json" },
            });
            if (!res.ok) throw new Error(`devices ${res.status}`);
            setDevices((await res.json()).devices || []);
        } catch {
            setDevices([]);
        }
    }, [shopId]);

    useEffect(() => {
        if (!canManage) return undefined;
        load();
        const t = setInterval(load, 30000);
        return () => clearInterval(t);
    }, [canManage, load]);

    if (!canManage || !shopId) return null;

    const deactivate = async (d) => {
        const label = d.name || "this device";
        if (
            !window.confirm(
                `Deactivate ${label}? It will be signed out and refused the next time it talks to the server.`,
            )
        ) {
            return;
        }
        setBusyDeviceId(d.device_id);
        try {
            const res = await fetch(`/shops/${shopId}/devices/${d.device_id}/wipe`, {
                method: "POST",
                credentials: "same-origin",
                headers: {
                    "Content-Type": "application/json",
                    Accept: "application/json",
                    "X-Requested-With": "XMLHttpRequest",
                    ...readCsrfHeaders(),
                },
            });
            if (res.ok) {
                toast.success(`${label} has been deactivated.`);
                load();
            } else {
                toast.error("Could not deactivate that device.");
            }
        } finally {
            setBusyDeviceId(null);
        }
    };

    const reactivate = async (d) => {
        const label = d.name || "this device";
        setBusyDeviceId(d.device_id);
        try {
            const res = await fetch(`/shops/${shopId}/devices/${d.device_id}/reactivate`, {
                method: "POST",
                credentials: "same-origin",
                headers: {
                    "Content-Type": "application/json",
                    Accept: "application/json",
                    "X-Requested-With": "XMLHttpRequest",
                    ...readCsrfHeaders(),
                },
            });
            if (res.ok) {
                toast.success(`${label} has been reactivated.`);
                load();
            } else {
                toast.error("Could not reactivate that device.");
            }
        } finally {
            setBusyDeviceId(null);
        }
    };

    const saveTax = async () => {
        const value = taxInput === "" ? null : Number(taxInput);
        if (value !== null && (!Number.isFinite(value) || value < 0 || value > 100)) {
            toast.error("Enter a tax rate between 0 and 100, or leave it blank for no tax.");
            return;
        }
        setSaving(true);
        try {
            const res = await fetch(`/shops/${shopId}/tax`, {
                method: "PATCH",
                credentials: "same-origin",
                headers: {
                    "Content-Type": "application/json",
                    Accept: "application/json",
                    "X-Requested-With": "XMLHttpRequest",
                    ...readCsrfHeaders(),
                },
                body: JSON.stringify({ tax_rate: value }),
            });
            if (!res.ok) throw new Error("save");
            applyShopSettings?.({ tax_rate: value });
            toast.success(
                value === null ? "Tax removed. Slips show no tax." : `Tax set to ${value}%.`,
            );
        } catch {
            toast.error("Could not save the tax rate.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="space-y-6">
            <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                    <div>
                        <h3 className="text-sm font-bold uppercase tracking-wide text-stone-700">
                            Devices in this shop
                        </h3>
                        <p className="mt-0.5 text-xs text-stone-500">
                            Deactivate a lost or stolen device to block its sync and wipe its shop data,
                            or reactivate it when recovered.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={load}
                        className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                    >
                        Refresh
                    </button>
                </div>

                {devices === null ? (
                    <p className="text-sm text-stone-500">Loading…</p>
                ) : devices.length === 0 ? (
                    <p className="text-sm text-stone-500">No devices have connected yet.</p>
                ) : (
                    <ul className="space-y-2">
                        {devices.map((d) => {
                            const busy = busyDeviceId === d.device_id;
                            return (
                                <li
                                    key={d.device_id}
                                    className="rounded-lg border border-stone-100 bg-stone-50 px-3.5 py-2.5 text-sm"
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex min-w-0 items-center gap-2">
                                            <span className="truncate font-semibold text-stone-800">
                                                {d.name || "Device"}
                                            </span>
                                            {d.is_kitchen && (
                                                <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-semibold text-orange-800">
                                                    Kitchen
                                                </span>
                                            )}
                                            {d.is_bar && (
                                                <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-800">
                                                    Bar
                                                </span>
                                            )}
                                            {d.can_print && (
                                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                                                    Printer
                                                </span>
                                            )}
                                        </div>
                                        <span className="flex shrink-0 items-center gap-2">
                                            <span
                                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                                                    d.removed
                                                        ? "bg-red-100 text-red-800"
                                                        : d.online
                                                          ? "bg-emerald-100 text-emerald-800"
                                                          : "bg-stone-200 text-stone-700"
                                                }`}
                                            >
                                                {d.removed
                                                    ? "Deactivated"
                                                    : d.online
                                                      ? "Online"
                                                      : "Offline"}
                                            </span>
                                            {!d.removed ? (
                                                <button
                                                    type="button"
                                                    disabled={busy}
                                                    onClick={() => deactivate(d)}
                                                    className="rounded-lg bg-red-600 px-3 py-1 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                                                >
                                                    Deactivate
                                                </button>
                                            ) : (
                                                <button
                                                    type="button"
                                                    disabled={busy}
                                                    onClick={() => reactivate(d)}
                                                    className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                                >
                                                    Reactivate
                                                </button>
                                            )}
                                        </span>
                                    </div>
                                    <p className="mt-1 text-xs text-stone-500">
                                        {d.user_name ? `${d.user_name} · ` : ""}Last synced{" "}
                                        {when(d.last_sync_at)}
                                    </p>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>

            <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
                <label
                    htmlFor="shop-tax"
                    className="mb-1 block text-xs font-bold uppercase tracking-wide text-stone-600"
                >
                    Tax rate (%)
                </label>
                <p className="mb-2 text-xs text-stone-500">
                    Leave blank for no tax line on printed slips.
                </p>
                <div className="flex max-w-md gap-2">
                    <input
                        id="shop-tax"
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        inputMode="decimal"
                        value={taxInput}
                        placeholder="No tax"
                        onChange={(e) => setTaxInput(e.target.value)}
                        className="min-w-0 flex-1 rounded-lg border border-stone-300 p-2.5 text-sm"
                    />
                    <button
                        type="button"
                        onClick={saveTax}
                        disabled={saving}
                        className="rounded-lg bg-[#14352E] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                    >
                        Save
                    </button>
                </div>
            </div>
        </div>
    );
}
