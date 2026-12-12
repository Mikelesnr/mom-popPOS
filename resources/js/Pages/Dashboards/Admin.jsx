import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import {
    Store,
    Users,
    PackageSearch,
    Settings2,
    Loader2,
    RefreshCw,
    CheckCircle2,
    XCircle,
    Clock3,
    Plus,
    CalendarPlus,
    AlertTriangle,
    ChevronLeft,
    ChevronRight,
    Search,
} from "lucide-react";

// Mirrors config/license.php → expiring_soon_days.
// Used as a fallback when the backend hasn't sent `is_expiring_soon` yet.
const EXPIRING_SOON_DAYS = 10;

function statusOf(row) {
    if (!row.has_explicit_license) {
        return { key: "grace", label: "Grace", tone: "amber" };
    }
    if (!row.license) {
        return { key: "none", label: "No license", tone: "stone" };
    }

    const days = row.license.days_remaining;
    // Prefer the server's flag; fall back to local math so the UI still
    // works if the backend hasn't been updated.
    const expiringSoon =
        row.license.is_expiring_soon ??
        (row.license.is_currently_valid &&
            typeof days === "number" &&
            days <= EXPIRING_SOON_DAYS);

    if (row.license.is_currently_valid) {
        if (expiringSoon) {
            return {
                key: "expiring",
                label:
                    typeof days === "number"
                        ? `Expires in ${days}d`
                        : "Expiring soon",
                tone: "amber",
            };
        }
        return { key: "active", label: "Active", tone: "emerald" };
    }
    if (row.license.paid_status && !row.license.is_currently_valid) {
        return { key: "expired", label: "Expired", tone: "red" };
    }
    return { key: "inactive", label: "Inactive", tone: "stone" };
}

const TONE = {
    emerald: "bg-emerald-50 text-emerald-700 border-emerald-200",
    red: "bg-red-50 text-red-700 border-red-200",
    amber: "bg-amber-50 text-amber-800 border-amber-200",
    stone: "bg-stone-100 text-stone-600 border-stone-200",
};

function Badge({ tone, children }) {
    return (
        <span
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${TONE[tone]}`}
        >
            {children}
        </span>
    );
}

function BadgeIcon({ statusKey }) {
    if (statusKey === "active") return <CheckCircle2 className="w-3 h-3" />;
    if (statusKey === "expiring" || statusKey === "expired")
        return <Clock3 className="w-3 h-3" />;
    if (statusKey === "inactive") return <XCircle className="w-3 h-3" />;
    return null;
}

function ExtendModal({ shop, onClose, onSaved }) {
    const [days, setDays] = useState(30);
    const [notes, setNotes] = useState("");
    const [saving, setSaving] = useState(false);

    const submit = async (e) => {
        e.preventDefault();
        if (!Number(days) || Number(days) < 1) {
            toast.error("Enter at least 1 day.");
            return;
        }
        setSaving(true);
        try {
            await axios.post(route("admin.shops.license.extend", shop.id), {
                days: Number(days),
                notes: notes.trim() || null,
            });
            toast.success(
                `Extended ${shop.name} by ${days} day${days === 1 ? "" : "s"}.`,
            );
            onSaved?.();
            onClose();
        } catch (err) {
            toast.error(
                err?.response?.data?.message || "Could not extend the license.",
            );
        } finally {
            setSaving(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
            onClick={onClose}
        >
            <form
                onSubmit={submit}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md bg-white rounded-2xl shadow-xl p-6 space-y-4"
            >
                <div>
                    <h3 className="font-bold text-stone-900">
                        Extend license — {shop.name}
                    </h3>
                    <p className="text-xs text-stone-500 mt-1">
                        Adds the given days after the current expiry (or from
                        today if the license has already lapsed).
                    </p>
                </div>

                <div>
                    <label className="block text-sm font-medium text-stone-700 mb-1">
                        Days to add
                    </label>
                    <input
                        type="number"
                        min="1"
                        max="3650"
                        value={days}
                        onChange={(e) => setDays(e.target.value)}
                        className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm"
                        autoFocus
                    />
                </div>

                <div>
                    <label className="block text-sm font-medium text-stone-700 mb-1">
                        Notes (optional)
                    </label>
                    <textarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        rows={3}
                        className="w-full border border-stone-300 rounded-lg px-3 py-2 text-sm"
                        placeholder="e.g. Paid via EcoCash, ref X"
                    />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 text-sm text-stone-600"
                        disabled={saving}
                    >
                        Cancel
                    </button>
                    <button
                        type="submit"
                        disabled={saving}
                        className="px-4 py-2 text-sm bg-[#1F6F4A] text-white rounded-lg disabled:opacity-50 flex items-center gap-2"
                    >
                        {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                        Extend
                    </button>
                </div>
            </form>
        </div>
    );
}

export default function Admin({ auth }) {
    const [shops, setShops] = useState([]);
    const [page, setPage] = useState(1);
    const [lastPage, setLastPage] = useState(1);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [busyShopId, setBusyShopId] = useState(null);
    const [extendingShop, setExtendingShop] = useState(null);
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");

    const fetchShops = useCallback(async (nextPage = page) => {
        setLoading(true);
        setError(null);
        try {
            const { data } = await axios.get(route("admin.shops.index"), {
                params: { page: nextPage },
            });
            // Laravel paginator: data.data is the collection,
            // data.current_page / last_page / total describe the page.
            setShops(data.data || []);
            setLastPage(data.last_page || 1);
            setTotal(data.total || 0);
            setPage(data.current_page || 1);
        } catch (err) {
            setError(
                err?.response?.data?.message ||
                "Failed to load shops. Please try again.",
            );
            toast.error("Could not load shops.");
        } finally {
            setLoading(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        fetchShops(1);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const rows = useMemo(() => {
        let out = shops;
        if (statusFilter !== "all") {
            out = out.filter((s) => statusOf(s).key === statusFilter);
        }
        const q = search.trim().toLowerCase();
        if (q) {
            out = out.filter(
                (s) =>
                    s.name.toLowerCase().includes(q) ||
                    s.owners.some(
                        (o) =>
                            o.name.toLowerCase().includes(q) ||
                            (o.email || "").toLowerCase().includes(q),
                    ),
            );
        }
        return out;
    }, [shops, search, statusFilter]);

    const activate = async (shop, days = 30) => {
        setBusyShopId(shop.id);
        try {
            await axios.post(route("admin.shops.license.activate", shop.id), {
                days,
            });
            toast.success(`${shop.name} activated for ${days} days.`);
            await fetchShops(page);
        } catch (err) {
            toast.error(err?.response?.data?.message || "Activation failed.");
        } finally {
            setBusyShopId(null);
        }
    };

    const deactivate = async (shop) => {
        if (
            !window.confirm(
                `Deactivate ${shop.name}? Their analytics and detailed cashup will be locked until reactivated.`,
            )
        ) {
            return;
        }
        setBusyShopId(shop.id);
        try {
            await axios.post(route("admin.shops.license.deactivate", shop.id));
            toast.success(`${shop.name} deactivated.`);
            await fetchShops(page);
        } catch (err) {
            toast.error(err?.response?.data?.message || "Deactivation failed.");
        } finally {
            setBusyShopId(null);
        }
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="bg-white p-6 shadow-sm rounded-xl border border-gray-100">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                            <Store className="w-6 h-6 text-[#1F6F4A]" />
                            Shop management
                        </h1>
                        <p className="text-gray-600 text-sm mt-1 max-w-xl">
                            Activate, extend, and deactivate shop licenses.
                            Until PayNow is wired up, this is the manual billing
                            control — anything you toggle here is what the
                            terminals will honour on their next status check.
                        </p>
                    </div>
                    <div className="flex items-center gap-2">
                        <span className="text-xs font-mono text-stone-500">
                            {total} shop{total === 1 ? "" : "s"}
                        </span>
                        <button
                            onClick={() => fetchShops(page)}
                            disabled={loading}
                            className="inline-flex items-center gap-2 bg-[#1F6F4A] text-white px-3 py-2 rounded-lg text-sm font-semibold disabled:opacity-50"
                        >
                            {loading ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <RefreshCw className="w-4 h-4" />
                            )}
                            Refresh
                        </button>
                    </div>
                </div>
            </div>

            {/* Filters */}
            <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[220px]">
                    <Search className="absolute left-3 top-2.5 w-4 h-4 text-stone-400" />
                    <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search by shop or owner…"
                        className="w-full pl-9 pr-3 py-2 border border-stone-300 rounded-lg text-sm"
                    />
                </div>
                <div className="flex gap-1 bg-stone-100 p-1 rounded-lg">
                    {[
                        ["all", "All"],
                        ["active", "Active"],
                        ["expiring", "Expiring"],
                        ["expired", "Expired"],
                        ["grace", "Grace"],
                        ["inactive", "Inactive"],
                    ].map(([value, label]) => (
                        <button
                            key={value}
                            onClick={() => setStatusFilter(value)}
                            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${statusFilter === value
                                    ? "bg-white text-stone-900 shadow-sm"
                                    : "text-stone-500 hover:text-stone-800"
                                }`}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Shops table */}
            <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden">
                {error && (
                    <div className="p-4 border-b border-red-100 bg-red-50 text-red-800 text-sm flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4" /> {error}
                    </div>
                )}
                <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                        <thead className="bg-stone-50 text-stone-600 text-xs uppercase tracking-wider">
                            <tr>
                                <th className="px-4 py-3 text-left">Shop</th>
                                <th className="px-4 py-3 text-left">Type</th>
                                <th className="px-4 py-3 text-left">Owner(s)</th>
                                <th className="px-4 py-3 text-left">Status</th>
                                <th className="px-4 py-3 text-right">Expires</th>
                                <th className="px-4 py-3 text-right">
                                    Days left
                                </th>
                                <th className="px-4 py-3 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100">
                            {loading && rows.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={7}
                                        className="px-4 py-10 text-center text-stone-500"
                                    >
                                        <Loader2 className="w-5 h-5 animate-spin inline mr-2" />
                                        Loading shops…
                                    </td>
                                </tr>
                            ) : rows.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={7}
                                        className="px-4 py-10 text-center text-stone-500"
                                    >
                                        No shops match these filters.
                                    </td>
                                </tr>
                            ) : (
                                rows.map((shop) => {
                                    const status = statusOf(shop);
                                    const busy = busyShopId === shop.id;
                                    const days = shop.license?.days_remaining;

                                    let daysClass = "text-stone-700";
                                    if (typeof days === "number") {
                                        if (days < 0) daysClass = "text-red-600";
                                        else if (days <= EXPIRING_SOON_DAYS)
                                            daysClass = "text-amber-600";
                                    }

                                    return (
                                        <tr
                                            key={shop.id}
                                            className={`hover:bg-stone-50 ${status.key === "expiring"
                                                    ? "bg-amber-50/40"
                                                    : ""
                                                }`}
                                        >
                                            <td className="px-4 py-3">
                                                <div className="font-medium text-stone-900">
                                                    {shop.name}
                                                </div>
                                                <div className="text-[11px] text-stone-400 font-mono">
                                                    {shop.id}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 capitalize text-stone-600">
                                                {shop.shop_type}
                                            </td>
                                            <td className="px-4 py-3 text-stone-600">
                                                {shop.owners.length === 0 ? (
                                                    <span className="text-stone-400 italic">
                                                        None linked
                                                    </span>
                                                ) : (
                                                    <div className="space-y-0.5">
                                                        {shop.owners.map((o) => (
                                                            <div key={o.id}>
                                                                <div className="text-stone-800">
                                                                    {o.name}
                                                                </div>
                                                                <div className="text-[11px] text-stone-400">
                                                                    {o.email}
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3">
                                                <Badge tone={status.tone}>
                                                    <BadgeIcon
                                                        statusKey={status.key}
                                                    />
                                                    {status.label}
                                                </Badge>
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono text-stone-600">
                                                {shop.license?.expires_at ??
                                                    "—"}
                                            </td>
                                            <td className="px-4 py-3 text-right font-mono">
                                                {days == null ? (
                                                    <span className="text-stone-400">
                                                        —
                                                    </span>
                                                ) : (
                                                    <span className={daysClass}>
                                                        {days}
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-right">
                                                <div className="inline-flex gap-1">
                                                    <button
                                                        onClick={() =>
                                                            activate(shop, 30)
                                                        }
                                                        disabled={busy}
                                                        title="Activate for 30 days"
                                                        className="inline-flex items-center gap-1 rounded-md bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 px-2 py-1 text-xs font-semibold disabled:opacity-50"
                                                    >
                                                        {busy ? (
                                                            <Loader2 className="w-3 h-3 animate-spin" />
                                                        ) : (
                                                            <Plus className="w-3 h-3" />
                                                        )}
                                                        30d
                                                    </button>
                                                    <button
                                                        onClick={() =>
                                                            setExtendingShop(
                                                                shop,
                                                            )
                                                        }
                                                        disabled={busy}
                                                        title="Extend by custom days"
                                                        className="inline-flex items-center gap-1 rounded-md bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200 px-2 py-1 text-xs font-semibold disabled:opacity-50"
                                                    >
                                                        <CalendarPlus className="w-3 h-3" />
                                                        Extend
                                                    </button>
                                                    <button
                                                        onClick={() =>
                                                            deactivate(shop)
                                                        }
                                                        disabled={busy}
                                                        title="Deactivate"
                                                        className="inline-flex items-center gap-1 rounded-md bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 px-2 py-1 text-xs font-semibold disabled:opacity-50"
                                                    >
                                                        <XCircle className="w-3 h-3" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                <div className="flex items-center justify-between px-4 py-3 border-t border-stone-100 text-sm">
                    <span className="text-stone-500">
                        Page {page} of {lastPage}
                    </span>
                    <div className="flex gap-2">
                        <button
                            onClick={() => fetchShops(page - 1)}
                            disabled={page <= 1 || loading}
                            className="inline-flex items-center gap-1 rounded-md border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-40"
                        >
                            <ChevronLeft className="w-3 h-3" /> Prev
                        </button>
                        <button
                            onClick={() => fetchShops(page + 1)}
                            disabled={page >= lastPage || loading}
                            className="inline-flex items-center gap-1 rounded-md border border-stone-200 px-3 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-50 disabled:opacity-40"
                        >
                            Next <ChevronRight className="w-3 h-3" />
                        </button>
                    </div>
                </div>
            </div>

            {/* Placeholder utility panels */}
            <div className="grid gap-4 md:grid-cols-3">
                <div className="p-5 bg-white shadow-sm rounded-xl border border-gray-100">
                    <div className="flex items-center gap-2 mb-2">
                        <Settings2 className="w-4 h-4 text-stone-500" />
                        <h2 className="font-semibold text-gray-800 text-sm">
                            System settings
                        </h2>
                    </div>
                    <p className="text-gray-500 text-xs">
                        Global environment properties and feature toggles.
                    </p>
                </div>
                <div className="p-5 bg-white shadow-sm rounded-xl border border-gray-100">
                    <div className="flex items-center gap-2 mb-2">
                        <Users className="w-4 h-4 text-stone-500" />
                        <h2 className="font-semibold text-gray-800 text-sm">
                            User management
                        </h2>
                    </div>
                    <p className="text-gray-500 text-xs">
                        Audit, modify, or provision cross-tenant system profile
                        access.
                    </p>
                </div>
                <div className="p-5 bg-white shadow-sm rounded-xl border border-gray-100">
                    <div className="flex items-center gap-2 mb-2">
                        <PackageSearch className="w-4 h-4 text-stone-500" />
                        <h2 className="font-semibold text-gray-800 text-sm">
                            Audit performance logs
                        </h2>
                    </div>
                    <p className="text-gray-500 text-xs">
                        Live telemetry, error flags, and secure operation
                        trails.
                    </p>
                </div>
            </div>

            {extendingShop && (
                <ExtendModal
                    shop={extendingShop}
                    onClose={() => setExtendingShop(null)}
                    onSaved={() => fetchShops(page)}
                />
            )}
        </div>
    );
}