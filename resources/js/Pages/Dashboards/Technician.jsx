import React, { useCallback, useEffect, useState } from "react";
import { Head } from "@inertiajs/react";
import axios from "axios";
import toast from "react-hot-toast";
import {
    Activity,
    AlertOctagon,
    CheckCircle2,
    Database,
    HardDrive,
    KeyRound,
    Loader2,
    MonitorSmartphone,
    Radio,
    RefreshCw,
    Search,
    ServerCrash,
    ShieldAlert,
    ShieldCheck,
    Store,
    Wrench,
    X,
} from "lucide-react";

const STATUS_STYLE = {
    operational: {
        label: "Operational",
        banner: "border-emerald-200 bg-emerald-50 text-emerald-900",
        badge: "bg-emerald-100 text-emerald-800 border-emerald-200",
        Icon: CheckCircle2,
    },
    degraded: {
        label: "Degraded",
        banner: "border-amber-200 bg-amber-50 text-amber-900",
        badge: "bg-amber-100 text-amber-800 border-amber-200",
        Icon: AlertOctagon,
    },
    outage: {
        label: "Outage detected",
        banner: "border-red-300 bg-red-50 text-red-900",
        badge: "bg-red-100 text-red-800 border-red-200",
        Icon: ServerCrash,
    },
};

const ROLE_LABELS = {
    owner: "Owner",
    shop_manager: "Shop manager",
    manager: "Manager",
};

const when = (iso) =>
    iso ? new Date(iso).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "Never";

export default function Technician({ auth }) {
    const [overview, setOverview] = useState(null);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [autoRefresh, setAutoRefresh] = useState(true);
    const [errorsPage, setErrorsPage] = useState(1);

    const [openedShop, setOpenedShop] = useState(null);
    const [loadingShop, setLoadingShop] = useState(false);
    const [busyKey, setBusyKey] = useState(null);

    const fetchOverview = useCallback(
        async (q = search, page = errorsPage) => {
            setLoading(true);
            try {
                const params = { errors_page: page };
                if (q.trim()) params.q = q.trim();
                const { data } = await axios.get(route("technician.overview"), { params });
                setOverview(data);
            } catch (err) {
                toast.error(err?.response?.data?.message || "Could not load system telemetry.");
            } finally {
                setLoading(false);
            }
        },
        [search, errorsPage],
    );

    useEffect(() => {
        fetchOverview("");
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (!autoRefresh) return undefined;
        const timer = setInterval(() => fetchOverview(search), 30000);
        return () => clearInterval(timer);
    }, [autoRefresh, fetchOverview, search]);

    const openShop = async (shopId) => {
        setLoadingShop(true);
        try {
            const { data } = await axios.get(route("technician.shops.show", shopId));
            setOpenedShop(data);
        } catch (err) {
            toast.error(err?.response?.data?.message || "Could not open shop details.");
        } finally {
            setLoadingShop(false);
        }
    };

    const sendPasswordReset = async (shopId, account) => {
        if (
            !window.confirm(
                `Send a password reset email to ${account.name} (${account.email})?`,
            )
        ) {
            return;
        }
        const key = `reset:${account.id}`;
        setBusyKey(key);
        try {
            const { data } = await axios.post(
                route("technician.shops.users.send-password-reset", [shopId, account.id]),
            );
            toast.success(data.message || `Password reset email sent to ${account.email}.`);
        } catch (err) {
            toast.error(err?.response?.data?.message || "Could not send password reset email.");
        } finally {
            setBusyKey(null);
        }
    };

    const disableDevice = async (shopId, device) => {
        const label = device.name || "this device";
        if (
            !window.confirm(
                `Disable ${label}? If stolen or lost, its shop data will be cleared and future requests refused.`,
            )
        ) {
            return;
        }
        const key = `device:${device.device_id}`;
        setBusyKey(key);
        try {
            await axios.post(
                route("technician.shops.devices.disable", [shopId, device.device_id]),
            );
            toast.success(`${label} disabled and blocked from syncing.`);
            await Promise.all([openShop(shopId), fetchOverview(search)]);
        } catch (err) {
            toast.error(err?.response?.data?.message || "Could not disable that device.");
        } finally {
            setBusyKey(null);
        }
    };

    const reactivateDevice = async (shopId, device) => {
        const label = device.name || "this device";
        const key = `device:${device.device_id}`;
        setBusyKey(key);
        try {
            await axios.post(
                route("technician.shops.devices.reactivate", [shopId, device.device_id]),
            );
            toast.success(`${label} reactivated.`);
            await Promise.all([openShop(shopId), fetchOverview(search)]);
        } catch (err) {
            toast.error(err?.response?.data?.message || "Could not reactivate that device.");
        } finally {
            setBusyKey(null);
        }
    };

    const health = overview?.health;
    const traffic = overview?.traffic;
    const activity = overview?.activity;
    const shops = overview?.shops || [];
    const series = traffic?.series || [];
    const maxRequests = Math.max(1, ...series.map((b) => b.requests || 0));

    const overallMeta =
        STATUS_STYLE[health?.overall] || STATUS_STYLE.operational;
    const OverallIcon = overallMeta.Icon;

    return (
        <div className="space-y-6">
            <Head title="Technician Monitor" />

            {/* Header + Overall System Status */}
            <div className={`rounded-xl border p-5 shadow-sm ${overallMeta.banner}`}>
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <div className="flex items-center gap-2">
                            <Wrench className="h-5 w-5" />
                            <h1 className="text-xl font-bold sm:text-2xl">
                                System technician console
                            </h1>
                            <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${overallMeta.badge}`}
                            >
                                <OverallIcon className="h-3.5 w-3.5" />
                                {overallMeta.label}
                            </span>
                        </div>
                        <p className="mt-1 text-sm opacity-85">
                            Signed in as {auth?.user?.name}. Monitor traffic and outages, inspect
                            shops, disable stolen devices, and trigger owner or manager password
                            resets.
                        </p>
                    </div>
                    <div className="flex items-center gap-3">
                        <label className="flex items-center gap-1.5 text-xs font-medium">
                            <input
                                type="checkbox"
                                checked={autoRefresh}
                                onChange={(e) => setAutoRefresh(e.target.checked)}
                                className="rounded border-stone-300"
                            />
                            Auto-refresh (30s)
                        </label>
                        <button
                            type="button"
                            onClick={() => fetchOverview(search)}
                            disabled={loading}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#14352E] px-3.5 py-2 text-xs font-semibold text-white disabled:opacity-50"
                        >
                            {loading ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                                <RefreshCw className="h-3.5 w-3.5" />
                            )}
                            Refresh
                        </button>
                    </div>
                </div>
            </div>

            {/* Infrastructure & Outage Probes */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase text-stone-500">
                            <Database className="h-4 w-4" /> Database
                        </span>
                        <ProbeBadge status={health?.database?.status} />
                    </div>
                    <p className="mt-2 text-lg font-bold text-stone-900">
                        {health?.database?.latency_ms != null
                            ? `${health.database.latency_ms} ms`
                            : "Unavailable"}
                    </p>
                    <p className="text-xs text-stone-500">
                        Driver: {health?.database?.driver || "—"}
                    </p>
                </div>

                <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase text-stone-500">
                            <HardDrive className="h-4 w-4" /> Cache & Storage
                        </span>
                        <ProbeBadge
                            status={
                                health?.cache?.status === "outage"
                                    ? "outage"
                                    : health?.storage?.status
                            }
                        />
                    </div>
                    <p className="mt-2 text-lg font-bold text-stone-900">
                        {health?.cache?.latency_ms != null
                            ? `${health.cache.latency_ms} ms`
                            : "Unavailable"}
                    </p>
                    <p className="text-xs text-stone-500">
                        Cache: {health?.cache?.driver || "—"} · Storage:{" "}
                        {health?.storage?.status || "—"}
                    </p>
                </div>

                <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase text-stone-500">
                            <Activity className="h-4 w-4" /> Queue & Jobs
                        </span>
                        <ProbeBadge
                            status={
                                (health?.queue?.failed_jobs || 0) > 0 ? "degraded" : "ok"
                            }
                        />
                    </div>
                    <p className="mt-2 text-lg font-bold text-stone-900">
                        {health?.queue?.failed_jobs ?? 0} failed
                    </p>
                    <p className="text-xs text-stone-500">
                        {health?.queue?.pending_jobs ?? 0} pending · driver{" "}
                        {health?.queue?.connection || "—"}
                    </p>
                </div>

                <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-xs font-semibold uppercase text-stone-500">
                            <Radio className="h-4 w-4" /> Mesh, Mail & Runtime
                        </span>
                        <ProbeBadge status={health ? "ok" : undefined} />
                    </div>
                    <p className="mt-2 text-sm font-bold text-stone-900">
                        STUN: {health?.mesh?.stun_configured ? "On" : "Off"} · TURN:{" "}
                        {health?.mesh?.turn_configured ? "On" : "Off"}
                    </p>
                    <p className="mt-1 text-xs text-stone-500">
                        Mail: {health?.mail?.mailer || "—"} · PHP {health?.runtime?.php || "—"}
                    </p>
                </div>
            </div>

            {/* Live Traffic & POS Platform Activity */}
            <div className="grid gap-4 lg:grid-cols-3">
                <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm lg:col-span-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h2 className="text-sm font-bold uppercase tracking-wide text-stone-700">
                                System traffic (last 30 minutes)
                            </h2>
                            <p className="text-xs text-stone-500">
                                Total HTTP & POS sync requests per minute
                            </p>
                        </div>
                        <div className="flex gap-4 text-xs text-stone-600">
                            <span>
                                <strong>{traffic?.requests_5m ?? 0}</strong> req / 5m
                            </span>
                            <span>
                                <strong>{traffic?.requests_60m ?? 0}</strong> req / 60m
                            </span>
                            <span>
                                <strong>{traffic?.avg_latency_ms ?? 0} ms</strong> avg
                            </span>
                        </div>
                    </div>

                    <div
                        className="mt-4 flex h-28 items-end gap-1 rounded-lg bg-stone-50 p-2"
                        aria-label="Traffic chart"
                    >
                        {series.length === 0 ? (
                            <p className="m-auto text-xs text-stone-400">No traffic data yet.</p>
                        ) : (
                            series.map((bucket) => {
                                const heightPct = Math.max(
                                    6,
                                    Math.round((bucket.requests / maxRequests) * 100),
                                );
                                const barColor =
                                    bucket.errors_5xx > 0
                                        ? "bg-red-500"
                                        : bucket.sync_requests > 0
                                          ? "bg-emerald-600"
                                          : "bg-sky-600";
                                return (
                                    <div
                                        key={bucket.time}
                                        title={`${bucket.time}: ${bucket.requests} req (${bucket.sync_requests} sync, ${bucket.errors_5xx} 5xx, ${bucket.avg_ms}ms)`}
                                        className="flex flex-1 flex-col items-center justify-end h-full"
                                    >
                                        <div
                                            className={`w-full rounded-t ${barColor}`}
                                            style={{ height: `${heightPct}%` }}
                                        />
                                    </div>
                                );
                            })
                        )}
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                        <div className="rounded-lg bg-stone-50 p-2.5">
                            <p className="text-stone-500">Sync calls (60m)</p>
                            <p className="mt-0.5 text-base font-bold text-stone-900">
                                {traffic?.sync_requests_60m ?? 0}
                            </p>
                        </div>
                        <div className="rounded-lg bg-stone-50 p-2.5">
                            <p className="text-stone-500">5xx errors (60m)</p>
                            <p
                                className={`mt-0.5 text-base font-bold ${
                                    (traffic?.errors_5xx_60m ?? 0) > 0
                                        ? "text-red-600"
                                        : "text-stone-900"
                                }`}
                            >
                                {traffic?.errors_5xx_60m ?? 0}
                            </p>
                        </div>
                        <div className="rounded-lg bg-stone-50 p-2.5">
                            <p className="text-stone-500">4xx errors (60m)</p>
                            <p className="mt-0.5 text-base font-bold text-stone-900">
                                {traffic?.errors_4xx_60m ?? 0}
                            </p>
                        </div>
                        <div className="rounded-lg bg-stone-50 p-2.5">
                            <p className="text-stone-500">Active sessions (15m)</p>
                            <p className="mt-0.5 text-base font-bold text-stone-900">
                                {activity?.active_sessions ?? 0}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Live POS Platform Summary */}
                <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm space-y-3">
                    <h2 className="text-sm font-bold uppercase tracking-wide text-stone-700">
                        Platform activity
                    </h2>
                    <dl className="divide-y divide-stone-100 text-sm">
                        <div className="flex justify-between py-2">
                            <dt className="text-stone-500">Online devices</dt>
                            <dd className="font-semibold text-stone-900">
                                {activity?.online_devices ?? 0} / {activity?.total_devices ?? 0}
                            </dd>
                        </div>
                        <div className="flex justify-between py-2">
                            <dt className="text-stone-500">Disabled devices</dt>
                            <dd className="font-semibold text-red-600">
                                {activity?.disabled_devices ?? 0}
                            </dd>
                        </div>
                        <div className="flex justify-between py-2">
                            <dt className="text-stone-500">Orders (1h / 24h)</dt>
                            <dd className="font-semibold text-stone-900">
                                {activity?.orders_last_hour ?? 0} / {activity?.orders_24h ?? 0}
                            </dd>
                        </div>
                        <div className="flex justify-between py-2">
                            <dt className="text-stone-500">Tables closed (24h)</dt>
                            <dd className="font-semibold text-stone-900">
                                {activity?.tables_24h ?? 0}
                            </dd>
                        </div>
                        <div className="flex justify-between py-2">
                            <dt className="text-stone-500">Open shifts right now</dt>
                            <dd className="font-semibold text-stone-900">
                                {activity?.open_shifts ?? 0}
                            </dd>
                        </div>
                        <div className="flex justify-between py-2">
                            <dt className="text-stone-500">Licenses active / expired</dt>
                            <dd className="font-semibold text-stone-900">
                                {activity?.active_licenses ?? 0} / {activity?.expired_licenses ?? 0}
                            </dd>
                        </div>
                    </dl>
                </div>
            </div>

            {/* Outage & Error Feed */}
            <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm space-y-3">
                <h2 className="text-sm font-bold uppercase tracking-wide text-stone-700">
                    Outage & error monitor
                </h2>
                {(!traffic?.recent_errors?.length &&
                    !health?.queue?.recent_failed?.length &&
                    !overview?.recent_log_errors?.total) ? (
                    <p className="text-sm text-emerald-700 flex items-center gap-1.5">
                        <ShieldCheck className="h-4 w-4" />
                        No 5xx incidents, failed jobs, or recent server log errors detected.
                    </p>
                ) : (
                    <div className="grid gap-4 md:grid-cols-2">
                        {traffic?.recent_errors?.length > 0 && (
                            <div className="space-y-1.5">
                                <p className="text-xs font-semibold text-red-700">
                                    Recent HTTP 5xx responses
                                </p>
                                <ul className="space-y-1 text-xs">
                                    {traffic.recent_errors.slice(0, 6).map((e, idx) => (
                                        <li
                                            key={`${e.at}-${idx}`}
                                            className="rounded bg-red-50 px-2.5 py-1.5 text-red-900"
                                        >
                                            <strong>{e.status}</strong> {e.method} {e.path} ·{" "}
                                            {e.duration_ms}ms · {when(e.at)}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                        {(health?.queue?.recent_failed?.length > 0 ||
                            overview?.recent_log_errors?.total > 0) && (
                            <div className="space-y-1.5">
                                <p className="text-xs font-semibold text-amber-800">
                                    Failed jobs & log errors
                                </p>
                                <ul className="space-y-1 text-xs">
                                    {(health?.queue?.recent_failed || []).map((j) => (
                                        <li
                                            key={j.uuid}
                                            className="rounded bg-amber-50 px-2.5 py-1.5 text-amber-950"
                                        >
                                            [Job {j.queue}] {j.summary} ({j.failed_at})
                                        </li>
                                    ))}
                                    {(overview?.recent_log_errors?.data || []).map((l, i) => (
                                        <li
                                            key={`${l.at}-${i}`}
                                            className="rounded bg-stone-100 px-2.5 py-1.5 text-stone-800"
                                        >
                                            <span className="text-stone-500">{l.at}</span> [{l.level}] {l.message}
                                        </li>
                                    ))}
                                </ul>
                                {overview?.recent_log_errors?.total > 0 && (
                                    <div className="flex items-center justify-between pt-1 text-xs text-stone-600">
                                        <button
                                            type="button"
                                            disabled={errorsPage <= 1}
                                            onClick={() => {
                                                const next = Math.max(1, errorsPage - 1);
                                                setErrorsPage(next);
                                                fetchOverview(search, next);
                                            }}
                                            className="rounded border border-stone-300 px-2.5 py-1 disabled:opacity-40"
                                        >
                                            Newer
                                        </button>
                                        <span>
                                            Page {overview.recent_log_errors.page} of {overview.recent_log_errors.last_page} ({overview.recent_log_errors.total} errors)
                                        </span>
                                        <button
                                            type="button"
                                            disabled={errorsPage >= overview.recent_log_errors.last_page}
                                            onClick={() => {
                                                const next = errorsPage + 1;
                                                setErrorsPage(next);
                                                fetchOverview(search, next);
                                            }}
                                            className="rounded border border-stone-300 px-2.5 py-1 disabled:opacity-40"
                                        >
                                            Older
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Shops Directory */}
            <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                        <h2 className="flex items-center gap-2 text-base font-bold text-stone-900">
                            <Store className="h-5 w-5 text-[#1F6F4A]" />
                            Shops support directory
                        </h2>
                        <p className="text-xs text-stone-500">
                            Open a shop to disable stolen devices or send password reset emails
                            to its owners and managers.
                        </p>
                    </div>
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            fetchOverview(search);
                        }}
                        className="flex gap-2"
                    >
                        <div className="relative">
                            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-stone-400" />
                            <input
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search shop or owner…"
                                className="rounded-lg border border-stone-300 pl-8 pr-3 py-1.5 text-sm"
                            />
                        </div>
                        <button
                            type="submit"
                            className="rounded-lg bg-stone-800 px-3 py-1.5 text-xs font-semibold text-white"
                        >
                            Search
                        </button>
                    </form>
                </div>

                <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                        <thead className="bg-stone-50 text-xs uppercase text-stone-600">
                            <tr>
                                <th className="px-3 py-2.5 text-left">Shop</th>
                                <th className="px-3 py-2.5 text-left">License</th>
                                <th className="px-3 py-2.5 text-right">Owners / Mgrs</th>
                                <th className="px-3 py-2.5 text-right">Devices (On/Off)</th>
                                <th className="px-3 py-2.5 text-right">Last sync</th>
                                <th className="px-3 py-2.5 text-right">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-stone-100">
                            {shops.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="py-8 text-center text-stone-500">
                                        {loading ? "Loading shops…" : "No shops found."}
                                    </td>
                                </tr>
                            ) : (
                                shops.map((shop) => (
                                    <tr key={shop.id} className="hover:bg-stone-50">
                                        <td className="px-3 py-2.5">
                                            <div className="font-medium text-stone-900">
                                                {shop.name}
                                            </div>
                                            <div className="text-[11px] capitalize text-stone-400">
                                                {shop.shop_type}
                                            </div>
                                        </td>
                                        <td className="px-3 py-2.5 capitalize text-stone-700">
                                            {shop.license_status}
                                        </td>
                                        <td className="px-3 py-2.5 text-right text-stone-600">
                                            {shop.owners_count} / {shop.managers_count}
                                        </td>
                                        <td className="px-3 py-2.5 text-right text-stone-600">
                                            <span className="text-emerald-700 font-semibold">
                                                {shop.online_devices_count}
                                            </span>{" "}
                                            / {shop.devices_count}
                                            {shop.disabled_devices_count > 0 && (
                                                <span className="ml-1 text-xs text-red-600">
                                                    ({shop.disabled_devices_count} disabled)
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-3 py-2.5 text-right text-xs text-stone-500">
                                            {when(shop.last_sync_at)}
                                        </td>
                                        <td className="px-3 py-2.5 text-right">
                                            <button
                                                type="button"
                                                onClick={() => openShop(shop.id)}
                                                className="rounded-lg bg-[#1F6F4A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#18593b]"
                                            >
                                                Open shop
                                            </button>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Open Shop Modal / Drawer */}
            {(loadingShop || openedShop) && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
                    onClick={() => !loadingShop && setOpenedShop(null)}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-6"
                    >
                        {loadingShop && !openedShop ? (
                            <div className="py-10 text-center text-sm text-stone-500">
                                <Loader2 className="mr-2 inline h-5 w-5 animate-spin" />
                                Opening shop…
                            </div>
                        ) : (
                            <>
                                <div className="flex items-start justify-between gap-4 border-b border-stone-100 pb-4">
                                    <div>
                                        <h3 className="text-lg font-bold text-stone-900">
                                            {openedShop.shop.name}
                                        </h3>
                                        <p className="text-xs text-stone-500 mt-0.5">
                                            License: <strong className="capitalize">{openedShop.shop.license_status}</strong>
                                            {openedShop.shop.expires_at
                                                ? ` (expires ${openedShop.shop.expires_at})`
                                                : ""}
                                            {" · "}Open shifts: {openedShop.shop.open_shifts}
                                            {" · "}24h orders: {openedShop.shop.orders_24h}
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setOpenedShop(null)}
                                        aria-label="Close shop view"
                                        className="rounded-full p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                                    >
                                        <X className="h-5 w-5" />
                                    </button>
                                </div>

                                {/* Owners & Managers Password Reset */}
                                <div className="space-y-2.5">
                                    <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-stone-600">
                                        <KeyRound className="h-4 w-4" />
                                        Owners & shop managers (password reset)
                                    </h4>
                                    {openedShop.accounts.length === 0 ? (
                                        <p className="text-sm text-stone-500">
                                            No owners or managers linked to this shop.
                                        </p>
                                    ) : (
                                        <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200">
                                            {openedShop.accounts.map((acc) => (
                                                <li
                                                    key={acc.id}
                                                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
                                                >
                                                    <div>
                                                        <p className="font-semibold text-stone-900">
                                                            {acc.name}{" "}
                                                            <span className="ml-1 rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-700">
                                                                {ROLE_LABELS[acc.role] || acc.role}
                                                            </span>
                                                        </p>
                                                        <p className="text-xs text-stone-500">
                                                            {acc.email}
                                                        </p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        disabled={busyKey === `reset:${acc.id}`}
                                                        onClick={() =>
                                                            sendPasswordReset(
                                                                openedShop.shop.id,
                                                                acc,
                                                            )
                                                        }
                                                        className="rounded-lg bg-stone-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-900 disabled:opacity-50"
                                                    >
                                                        Send password reset
                                                    </button>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>

                                {/* Shop Devices — Disable Stolen or Reactivate */}
                                <div className="space-y-2.5">
                                    <h4 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-stone-600">
                                        <MonitorSmartphone className="h-4 w-4" />
                                        Shop devices (disable stolen / lost device)
                                    </h4>
                                    {openedShop.devices.length === 0 ? (
                                        <p className="text-sm text-stone-500">
                                            No devices paired to this shop yet.
                                        </p>
                                    ) : (
                                        <ul className="divide-y divide-stone-100 rounded-xl border border-stone-200">
                                            {openedShop.devices.map((d) => (
                                                <li
                                                    key={d.device_id}
                                                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-sm"
                                                >
                                                    <div>
                                                        <p className="font-semibold text-stone-900">
                                                            {d.name || "Device"}{" "}
                                                            <span
                                                                className={`ml-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                                                    d.removed
                                                                        ? "bg-red-100 text-red-800"
                                                                        : d.online
                                                                          ? "bg-emerald-100 text-emerald-800"
                                                                          : "bg-stone-100 text-stone-700"
                                                                }`}
                                                            >
                                                                {d.removed
                                                                    ? "Disabled"
                                                                    : d.online
                                                                      ? "Online"
                                                                      : "Offline"}
                                                            </span>
                                                        </p>
                                                        <p className="text-xs text-stone-500">
                                                            {d.user_name ? `${d.user_name} · ` : ""}
                                                            Last synced {when(d.last_sync_at)}
                                                        </p>
                                                    </div>
                                                    {!d.removed ? (
                                                        <button
                                                            type="button"
                                                            disabled={
                                                                busyKey === `device:${d.device_id}`
                                                            }
                                                            onClick={() =>
                                                                disableDevice(openedShop.shop.id, d)
                                                            }
                                                            className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                                                        >
                                                            <ShieldAlert className="h-3.5 w-3.5" />
                                                            Disable device
                                                        </button>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            disabled={
                                                                busyKey === `device:${d.device_id}`
                                                            }
                                                            onClick={() =>
                                                                reactivateDevice(
                                                                    openedShop.shop.id,
                                                                    d,
                                                                )
                                                            }
                                                            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                                        >
                                                            Reactivate
                                                        </button>
                                                    )}
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

function ProbeBadge({ status }) {
    if (status === "ok") {
        return (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                OK
            </span>
        );
    }
    if (status === "degraded") {
        return (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                Degraded
            </span>
        );
    }
    if (status === "outage") {
        return (
            <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-800">
                Outage
            </span>
        );
    }
    return (
        <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-semibold text-stone-600">
            Checking…
        </span>
    );
}
