import React, { useState } from "react";
import { MonitorSmartphone, Printer, RefreshCw, Wifi } from "lucide-react";
import { useDeviceSync } from "./DeviceSyncProvider";
import ShopAdmin from "./ShopAdmin";

/**
 * Dedicated Devices & shop terminal settings tab for Manager and Shop Manager
 * dashboards. Replaces having shop-wide device management and tax settings
 * crowded inside the floating status pill.
 */
export default function DevicesManager() {
    const sync = useDeviceSync();
    const [nameDraft, setNameDraft] = useState(null);
    const [savingSetting, setSavingSetting] = useState(false);

    if (!sync.enabled) {
        return (
            <div className="rounded-xl border border-stone-200 bg-white p-6 text-sm text-stone-500">
                Device management is only available for terminals paired to a shop.
            </div>
        );
    }

    const commitName = () => {
        if (nameDraft !== null && nameDraft.trim()) sync.setDeviceName(nameDraft);
        setNameDraft(null);
    };

    const linked = sync.peers.length;
    const online = sync.status?.online || [];

    return (
        <div className="mx-auto max-w-4xl space-y-6">
            <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                        <h2 className="flex items-center gap-2 text-xl font-bold text-stone-900">
                            <MonitorSmartphone className="h-5 w-5 text-[#1F6F4A]" />
                            Devices & print stations
                        </h2>
                        <p className="mt-1 text-sm text-stone-500">
                            Configure this terminal, manage paired shop devices (deactivate or
                            reactivate), and control receipt printing and tax settings.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => sync.syncNow?.()}
                        disabled={linked === 0}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-40"
                    >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Sync mesh ({linked} linked)
                    </button>
                </div>

                <div className="mt-5 grid gap-5 sm:grid-cols-2">
                    <div className="space-y-3 rounded-xl bg-stone-50 p-4">
                        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-stone-600">
                            <Wifi className="h-3.5 w-3.5" />
                            This device
                        </h3>
                        <input
                            value={nameDraft ?? sync.deviceName}
                            onChange={(e) => setNameDraft(e.target.value)}
                            onBlur={commitName}
                            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                            maxLength={40}
                            className="w-full rounded-lg border border-stone-300 bg-white p-2.5 text-sm"
                            placeholder="e.g. Kitchen, Bar, Manager phone"
                        />
                        <label className="flex items-center gap-3 text-sm text-stone-700">
                            <input
                                type="checkbox"
                                checked={sync.canPrint}
                                onChange={(e) => sync.setCanPrint(e.target.checked)}
                                className="h-4 w-4 rounded border-stone-300 text-[#14352E]"
                            />
                            A printer is connected to this device
                        </label>
                        <label className="flex items-center gap-3 text-sm text-stone-700">
                            <input
                                type="checkbox"
                                checked={sync.isKitchen}
                                onChange={(e) => sync.setKitchen(e.target.checked)}
                                className="h-4 w-4 rounded border-stone-300 text-[#14352E]"
                            />
                            This is the kitchen device
                        </label>
                        <label className="flex items-center gap-3 text-sm text-stone-700">
                            <input
                                type="checkbox"
                                checked={sync.isBar}
                                onChange={(e) => sync.setBar(e.target.checked)}
                                className="h-4 w-4 rounded border-stone-300 text-[#14352E]"
                            />
                            This is the bar device
                        </label>
                    </div>

                    <div className="space-y-3 rounded-xl bg-stone-50 p-4">
                        <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-stone-600">
                            <Printer className="h-3.5 w-3.5" />
                            Printing & station role
                        </h3>
                        <div>
                            <label className="block text-xs font-medium text-stone-600">
                                Print bills on
                            </label>
                            <select
                                value={sync.routes.bill}
                                onChange={(e) => sync.setRoute("bill", e.target.value)}
                                className="mt-1 w-full rounded-lg border border-stone-300 bg-white p-2.5 text-sm"
                            >
                                <option value="">This device (browser print)</option>
                                {sync.printers.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        {sync.canManageShop && (
                            <label className="flex items-start gap-3 pt-1 text-sm text-stone-700">
                                <input
                                    type="checkbox"
                                    checked={sync.shopSettings.autoPrintReceipts}
                                    disabled={savingSetting}
                                    onChange={async (e) => {
                                        setSavingSetting(true);
                                        await sync.setAutoPrintReceipts(e.target.checked);
                                        setSavingSetting(false);
                                    }}
                                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-stone-300 text-[#14352E]"
                                />
                                <span>
                                    Auto-print customer receipts when paid
                                    <span className="block text-xs text-stone-500">
                                        Applies to all devices in the shop ({online.length} currently
                                        seen online).
                                    </span>
                                </span>
                            </label>
                        )}
                    </div>
                </div>
            </div>

            <ShopAdmin
                shopId={sync.shopId}
                canManage={sync.canManageShop}
                shopSettings={sync.shopSettings}
                applyShopSettings={sync.applyShopSettings}
            />
        </div>
    );
}
