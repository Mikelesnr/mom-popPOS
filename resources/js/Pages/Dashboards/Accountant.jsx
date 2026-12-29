import React, { useEffect, useState } from "react";
import { Head } from "@inertiajs/react";
import ShopSubscriptions from "@/Components/Admin/ShopSubscriptions";
import axios from "axios";
import toast from "react-hot-toast";

const BADGE = {
    active: "bg-emerald-100 text-emerald-800",
    expired: "bg-red-100 text-red-800",
    none: "bg-gray-200 text-gray-700",
};
const LABEL = { active: "Paid up", expired: "Overdue", none: "Not set up" };

/**
 * Shop accounts for system accountants: who has paid, who is overdue, and what to
 * do about it. Payments are recorded by hand until a payment method is connected.
 */
export default function Accountant({ auth }) {
    const [data, setData] = useState({ shops: [], my_requests: [] });
    const [loading, setLoading] = useState(true);
    const [form, setForm] = useState({}); // shopId -> { days, reason, mode }
    const [subscriptionsVersion, setSubscriptionsVersion] = useState(0);

    const accountantAuth = {
        ...auth,
        user: {
            ...auth?.user,
            role: auth?.user?.role || "system_accountant",
        },
    };

    const load = async () => {
        try {
            const { data: d } = await axios.get(route("accountant.index"));
            setData(d);
        } catch {
            toast.error("Could not load shop accounts.");
        } finally {
            setLoading(false);
        }
    };
    useEffect(() => {
        load();
    }, []);

    const set = (id, patch) => setForm((f) => ({ ...f, [id]: { ...(f[id] || {}), ...patch } }));

    const warn = async (shop) => {
        try {
            const { data: d } = await axios.post(route("accountant.shops.warn", shop.id), {});
            toast.success(`Reminder sent to ${d.sent_to} owner(s) of ${shop.name}.`);
        } catch (err) {
            toast.error(err?.response?.data?.message || "Could not send the reminder.");
        }
    };

    const recordPayment = async (shop) => {
        const days = Number(form[shop.id]?.days || 30);
        try {
            const { data: d } = await axios.post(route("accountant.shops.payments", shop.id), { days });
            toast.success(`${shop.name} is paid up until ${d.expires_at}.`);
            load();
            setSubscriptionsVersion((v) => v + 1);
        } catch (err) {
            toast.error(err?.response?.data?.errors?.days?.[0] || "Could not record that payment.");
        }
    };

    const requestException = async (shop) => {
        const f = form[shop.id] || {};
        try {
            await axios.post(route("accountant.shops.exceptions", shop.id), {
                days: Number(f.days || 30),
                reason: f.reason || "",
            });
            toast.success("Request sent to the system admin.");
            set(shop.id, { reason: "", mode: null });
            load();
        } catch (err) {
            toast.error(err?.response?.data?.errors?.reason?.[0] || "Could not send the request.");
        }
    };

    return (
        <div className="space-y-6">
            <Head title="Accountant" />

            <ShopSubscriptions
                auth={accountantAuth}
                refreshKey={subscriptionsVersion}
                onLicenseChanged={load}
            />

            <div className="space-y-6">
                <div>
                    <h2 className="text-xl font-bold text-gray-900">Shop accounts</h2>
                    <p className="text-sm text-gray-500">Welcome, {auth.user.name}. Payments are recorded here by hand until online payments are connected.</p>
                </div>

                <div className="bg-white rounded-xl shadow-sm border border-gray-200 divide-y divide-gray-100">
                    {loading && <p className="p-4 text-sm text-gray-500">Loading…</p>}
                    {!loading && data.shops.length === 0 && <p className="p-4 text-sm text-gray-500">No shops yet.</p>}
                    {data.shops.map((shop) => {
                        const f = form[shop.id] || {};
                        return (
                            <div key={shop.id} className="p-4 space-y-3">
                                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="font-semibold text-gray-900 truncate">{shop.name}</p>
                                        <p className="text-xs text-gray-500 truncate">
                                            {shop.owners.join(", ") || "No owner email"}
                                            {shop.expires_at ? ` · paid until ${shop.expires_at}` : ""}
                                            {shop.days_remaining !== null ? ` (${shop.days_remaining} days left)` : ""}
                                        </p>
                                    </div>
                                    <span className={`self-start rounded-full px-2.5 py-0.5 text-xs font-semibold ${BADGE[shop.status]}`}>
                                        {LABEL[shop.status]}
                                    </span>
                                </div>

                                <div className="flex flex-wrap gap-2">
                                    <button onClick={() => warn(shop)} className="rounded-lg bg-amber-500 px-3 py-2 text-xs font-semibold text-slate-950">
                                        Send payment reminder
                                    </button>
                                    <button onClick={() => set(shop.id, { mode: f.mode === "payment" ? null : "payment" })} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white">
                                        Record payment
                                    </button>
                                    <button onClick={() => set(shop.id, { mode: f.mode === "exception" ? null : "exception" })} disabled={shop.pending_request} className="rounded-lg bg-gray-800 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">
                                        {shop.pending_request ? "Exception pending" : "Request exception"}
                                    </button>
                                </div>

                                {f.mode === "payment" && (
                                    <div className="flex gap-2 items-center">
                                        <input type="number" min="1" max="3650" value={f.days ?? 30} onChange={(e) => set(shop.id, { days: e.target.value })} className="w-28 rounded-lg border border-gray-300 p-2 text-sm" />
                                        <span className="text-sm text-gray-600">days paid</span>
                                        <button onClick={() => recordPayment(shop)} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white">Save payment</button>
                                    </div>
                                )}

                                {f.mode === "exception" && (
                                    <div className="space-y-2">
                                        <div className="flex gap-2 items-center">
                                            <input type="number" min="1" max="365" value={f.days ?? 30} onChange={(e) => set(shop.id, { days: e.target.value })} className="w-28 rounded-lg border border-gray-300 p-2 text-sm" />
                                            <span className="text-sm text-gray-600">extra days</span>
                                        </div>
                                        <textarea value={f.reason || ""} onChange={(e) => set(shop.id, { reason: e.target.value })} placeholder="Why does this shop need an exception?" rows={2} className="w-full rounded-lg border border-gray-300 p-2 text-sm" />
                                        <button onClick={() => requestException(shop)} className="rounded-lg bg-gray-800 px-3 py-2 text-xs font-semibold text-white">Send to admin</button>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>

                <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-4">
                    <h2 className="font-semibold text-gray-900 mb-2">Your requests</h2>
                    {data.my_requests.length === 0 && <p className="text-sm text-gray-500">You have not sent any requests.</p>}
                    <ul className="divide-y divide-gray-100">
                        {data.my_requests.map((r) => (
                            <li key={r.id} className="py-2 text-sm">
                                <span className="font-medium">{r.shop}</span>: {r.days} days, <span className="capitalize">{r.status}</span>
                                {r.decision_note ? ` (${r.decision_note})` : ""}
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
        </div>
    );
}
