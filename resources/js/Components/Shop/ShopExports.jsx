import React, { useState } from "react";

/**
 * Download the shop's sales or stock as a spreadsheet (CSV), so a shop can always
 * take its records with it. Owners see the shops they own.
 */
export default function ShopExports({ shops = [] }) {
    const [shopId, setShopId] = useState(shops[0]?.id ?? "");
    const today = new Date().toISOString().slice(0, 10);
    const monthAgo = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    const [from, setFrom] = useState(monthAgo);
    const [to, setTo] = useState(today);

    if (!shops.length) return null;

    const q = `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
    const base = `/shops/${shopId}/exports`;

    return (
        <div className="bg-white p-4 sm:p-6 rounded-xl shadow-sm border border-gray-200 space-y-4">
            <div>
                <h2 className="text-lg font-bold text-gray-900">Download your records</h2>
                <p className="text-sm text-gray-500">Spreadsheets you can open in Excel or Google Sheets.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="text-sm text-gray-700">
                    Shop
                    <select value={shopId} onChange={(e) => setShopId(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 p-2.5">
                        {shops.map((s) => (
                            <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                    </select>
                </label>
                <label className="text-sm text-gray-700">
                    From
                    <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 p-2.5" />
                </label>
                <label className="text-sm text-gray-700">
                    To
                    <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 p-2.5" />
                </label>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
                <a href={`${base}/sales.csv${q}`} className="flex-1 text-center rounded-lg bg-[#14352E] text-white py-2.5 font-semibold text-sm">
                    Sales and tables (CSV)
                </a>
                <a href={`${base}/stock.csv`} className="flex-1 text-center rounded-lg bg-gray-800 text-white py-2.5 font-semibold text-sm">
                    Stock (CSV)
                </a>
            </div>
        </div>
    );
}
