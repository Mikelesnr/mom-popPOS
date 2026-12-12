import React, { useState, useEffect, useMemo } from "react";
import axios from "axios";
import {
    BarChart,
    Bar,
    Line,
    XAxis,
    YAxis,
    Tooltip,
    ResponsiveContainer,
    CartesianGrid,
    Legend,
    ComposedChart,
    Cell,
} from "recharts";
import {
    CalendarRange,
    TrendingUp,
    DollarSign,
    AlertTriangle,
    Users,
    PackageSearch,
    Loader2,
    Lock,
    X,
    Clock3,
    MessageCircle,
    RefreshCw,
} from "lucide-react";
import {
    getCachedPaidStatus,
    getCachedLicense,
    refreshPaidStatus,
    EXPIRING_SOON_DAYS,
} from "./LicenseStatus";

// Brand palette
const COLORS = {
    forest: "#1F6F4A",
    red: "#D8392A",
    gold: "#D4A017",
    cream: "#FDF8F0",
    slate: "#94a3b8",
    bar: "#2B6CA3",
    kitchen: "#E07B39",
    neither: "#A8A29E",
};

const WHATSAPP_URL = "https://wa.me/263773270659";

const money = (n) => `$${Number(n || 0).toFixed(2)}`;

function shiftLabel(row) {
    if (!row.opened_at) return row.date;
    const opened = new Date(row.opened_at);
    const day = opened.toLocaleDateString(undefined, {
        day: "2-digit",
        month: "short",
    });
    const time = opened.toLocaleTimeString(undefined, {
        hour: "numeric",
        minute: "2-digit",
    });
    return `${day}, ${time}`;
}

function shiftTimeRange(row) {
    if (!row.opened_at) return "";
    const opened = new Date(row.opened_at);
    const closed = row.closed_at ? new Date(row.closed_at) : null;
    const fmt = (d) =>
        d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    return closed ? `${fmt(opened)} – ${fmt(closed)}` : fmt(opened);
}

export default function AuditComponent({ shopId }) {
    const today = new Date();
    const lastWeek = new Date();
    lastWeek.setDate(today.getDate() - 7);

    const [dateRange, setDateRange] = useState({
        startDate: lastWeek.toISOString().split("T")[0],
        endDate: today.toISOString().split("T")[0],
    });

    const [loading, setLoading] = useState(false);
    const [auditData, setAuditData] = useState([]);
    const [selectedShiftId, setSelectedShiftId] = useState(null);
    const [isPaid, setIsPaid] = useState(getCachedPaidStatus());
    const [license, setLicense] = useState(() => getCachedLicense());
    const [refreshingLicense, setRefreshingLicense] = useState(false);

    const refreshLicense = async () => {
        if (!shopId) return;
        setRefreshingLicense(true);
        try {
            const data = await refreshPaidStatus(shopId);
            if (data) {
                setIsPaid(data.paid_status);
                setLicense({
                    paid_status: data.paid_status,
                    expires_at: data.expires_at ?? null,
                    days_remaining: data.days_remaining ?? null,
                    refreshed_at: new Date().toISOString(),
                });
            }
        } finally {
            setRefreshingLicense(false);
        }
    };

    useEffect(() => {
        refreshLicense();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [shopId]);

    useEffect(() => {
        if (shopId && isPaid) fetchAuditData();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [shopId, dateRange, isPaid]);

    if (!isPaid) {
        return (
            <div
                className="p-8 rounded-xl shadow-sm border border-stone-200 text-center space-y-3"
                style={{ backgroundColor: COLORS.cream }}
            >
                <div className="flex justify-center">
                    <div
                        className="p-3 rounded-full"
                        style={{ backgroundColor: "#fdecea" }}
                    >
                        <Lock size={22} style={{ color: COLORS.red }} />
                    </div>
                </div>
                <h2 className="text-lg font-bold text-stone-800">
                    Metrics Unavailable
                </h2>
                <p className="text-sm text-stone-600 max-w-md mx-auto">
                    Your subscription for this feature isn't active. Cashup
                    still works as normal — just close out each shift and count
                    it manually until this is sorted.
                </p>
                <p className="text-xs text-stone-500">
                    Contact us on WhatsApp{" "}
                    <a
                        href={WHATSAPP_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="font-semibold underline"
                        style={{ color: COLORS.forest }}
                    >
                        +263 77 327 0659
                    </a>{" "}
                    to renew.
                </p>
                <button
                    onClick={refreshLicense}
                    disabled={refreshingLicense}
                    className="inline-flex items-center gap-2 text-xs text-stone-500 hover:text-stone-700 disabled:opacity-50 mt-2"
                >
                    <RefreshCw
                        className={`w-3 h-3 ${refreshingLicense ? "animate-spin" : ""}`}
                    />
                    Already renewed? Refresh
                </button>
            </div>
        );
    }

    const fetchAuditData = async () => {
        setLoading(true);
        try {
            const response = await axios.get("/audit/data", {
                params: { shopId, ...dateRange },
            });
            setAuditData(response.data);
            setSelectedShiftId(null);
        } catch (error) {
            console.error("Audit Fetch Error:", error);
        } finally {
            setLoading(false);
        }
    };

    const chartData = useMemo(
        () =>
            auditData.map((d) => ({
                ...d,
                label: shiftLabel(d),
                // Pre-compute the three cost-of-sales amounts (item + waste)
                // so the station chart reads clean values without doing math
                // inline in every bar.
                stationBarCost:
                    Number(d.itemCostBar || 0) + Number(d.wasteCostBar || 0),
                stationKitchenCost:
                    Number(d.itemCostKitchen || 0) +
                    Number(d.wasteCostKitchen || 0),
                stationNeitherCost:
                    Number(d.itemCostNeither || 0) +
                    Number(d.wasteCostNeither || 0),
            })),
        [auditData],
    );

    const totals = useMemo(() => {
        const totalSales = auditData.reduce((a, d) => a + d.sales, 0);
        const totalVariance = auditData.reduce((a, d) => a + d.variance, 0);
        const avgCogsAfter =
            auditData.length > 0
                ? auditData.reduce((a, d) => a + d.cogsPctAfter, 0) /
                auditData.length
                : 0;
        const totalCogsBar = auditData.reduce(
            (a, d) =>
                a +
                Number(d.itemCostBar || 0) +
                Number(d.wasteCostBar || 0),
            0,
        );
        const totalCogsKitchen = auditData.reduce(
            (a, d) =>
                a +
                Number(d.itemCostKitchen || 0) +
                Number(d.wasteCostKitchen || 0),
            0,
        );
        return {
            totalSales,
            totalVariance,
            avgCogsAfter,
            totalCogsBar,
            totalCogsKitchen,
        };
    }, [auditData]);

    const selectedShift = useMemo(
        () => auditData.find((d) => d.shift_id === selectedShiftId) || null,
        [auditData, selectedShiftId],
    );

    const handleBarClick = (data) => {
        if (data && data.shift_id) {
            setSelectedShiftId(data.shift_id);
        }
    };

    const expiringSoon =
        isPaid &&
        license &&
        typeof license.days_remaining === "number" &&
        license.days_remaining >= 0 &&
        license.days_remaining <= EXPIRING_SOON_DAYS;

    const CustomTooltip = ({ active, payload }) => {
        if (active && payload && payload.length > 0) {
            const data = payload[0].payload;
            return (
                <div className="bg-white p-3 border border-stone-200 shadow-lg text-xs rounded-lg w-64">
                    <p className="font-bold border-b border-stone-100 pb-1 mb-2 text-stone-800">
                        {data.label}
                    </p>
                    <p className="mb-2 text-stone-500 italic">
                        Staff:{" "}
                        {data.staff_names && data.staff_names.length > 0
                            ? data.staff_names.join(", ")
                            : "None"}
                    </p>
                    <p className="flex justify-between">
                        <span>Sales</span>
                        <span className="font-semibold">
                            {money(data.sales)}
                        </span>
                    </p>
                    <p
                        className="flex justify-between"
                        style={{
                            color:
                                data.variance < 0 ? COLORS.red : COLORS.forest,
                        }}
                    >
                        <span>Variance</span>
                        <span className="font-semibold">
                            {money(data.variance)}
                        </span>
                    </p>
                </div>
            );
        }
        return null;
    };

    const TooltipCostOfSales = ({ active, payload }) => {
        if (active && payload && payload.length > 0) {
            const data = payload[0].payload;
            return (
                <div className="bg-white p-3 border border-stone-200 shadow-lg text-xs rounded-lg w-64">
                    <p className="font-bold border-b border-stone-100 pb-1 mb-2 text-stone-800">
                        {data.label}
                    </p>
                    <p className="mb-2 text-stone-500 italic">
                        Staff:{" "}
                        {data.staff_names && data.staff_names.length > 0
                            ? data.staff_names.join(", ")
                            : "None"}
                    </p>
                    <p className="flex justify-between">
                        <span>COGS % Before</span>
                        <span className="font-semibold">
                            {data.cogsPctBefore.toFixed(2)}%
                        </span>
                    </p>
                    <p className="flex justify-between">
                        <span>COGS % After</span>
                        <span className="font-semibold text-red-600">
                            {data.cogsPctAfter.toFixed(2)}%
                        </span>
                    </p>
                </div>
            );
        }
        return null;
    };

    const TooltipStation = ({ active, payload }) => {
        if (active && payload && payload.length > 0) {
            const data = payload[0].payload;
            return (
                <div className="bg-white p-3 border border-stone-200 shadow-lg text-xs rounded-lg w-64">
                    <p className="font-bold border-b border-stone-100 pb-1 mb-2 text-stone-800">
                        {data.label}
                    </p>
                    <p className="flex justify-between">
                        <span style={{ color: COLORS.bar }}>Bar</span>
                        <span className="font-semibold">
                            {money(data.stationBarCost)}
                        </span>
                    </p>
                    <p className="flex justify-between">
                        <span style={{ color: COLORS.kitchen }}>Kitchen</span>
                        <span className="font-semibold">
                            {money(data.stationKitchenCost)}
                        </span>
                    </p>
                    {data.stationNeitherCost > 0 && (
                        <p className="flex justify-between">
                            <span style={{ color: COLORS.neither }}>
                                Unallocated
                            </span>
                            <span className="font-semibold">
                                {money(data.stationNeitherCost)}
                            </span>
                        </p>
                    )}
                </div>
            );
        }
        return null;
    };

    return (
        <div
            className="p-6 rounded-xl shadow-sm border border-stone-200 space-y-6"
            style={{ backgroundColor: COLORS.cream }}
        >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h2 className="text-xl font-bold text-stone-800 flex items-center gap-2">
                        <PackageSearch
                            size={20}
                            style={{ color: COLORS.forest }}
                        />
                        Audit Dashboard
                    </h2>
                    <p className="text-xs text-stone-500 mt-0.5">
                        Sales, cost of goods, and stock variance — one bar per
                        shift
                    </p>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        onClick={refreshLicense}
                        disabled={refreshingLicense}
                        title="Refresh license status"
                        className="p-2 rounded-lg border border-stone-200 bg-white text-stone-500 hover:text-stone-700 disabled:opacity-40"
                    >
                        <RefreshCw
                            className={`w-4 h-4 ${refreshingLicense ? "animate-spin" : ""}`}
                        />
                    </button>
                    <div className="flex items-center gap-2 bg-white border border-stone-200 rounded-lg px-3 py-2">
                        <CalendarRange size={16} className="text-stone-400" />
                        <input
                            type="date"
                            value={dateRange.startDate}
                            onChange={(e) =>
                                setDateRange({
                                    ...dateRange,
                                    startDate: e.target.value,
                                })
                            }
                            className="text-sm outline-none bg-transparent"
                        />
                        <span className="text-stone-300">→</span>
                        <input
                            type="date"
                            value={dateRange.endDate}
                            onChange={(e) =>
                                setDateRange({
                                    ...dateRange,
                                    endDate: e.target.value,
                                })
                            }
                            className="text-sm outline-none bg-transparent"
                        />
                    </div>
                </div>
            </div>

            {/* Expiring-soon banner */}
            {expiringSoon && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 flex items-start gap-3">
                    <Clock3 className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />
                    <div className="text-sm flex-1">
                        <p className="font-semibold text-amber-900">
                            {license.days_remaining === 0
                                ? "Your license expires today."
                                : `Your license expires in ${license.days_remaining} day${license.days_remaining === 1 ? "" : "s"}.`}
                        </p>
                        <p className="text-amber-800 mt-0.5">
                            Analytics will lock when it lapses.
                        </p>
                        <a
                            href={WHATSAPP_URL}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 mt-2 text-xs font-semibold text-amber-900 underline"
                        >
                            <MessageCircle className="w-3 h-3" />
                            Renew on WhatsApp
                        </a>
                    </div>
                </div>
            )}

            {loading ? (
                <div className="flex items-center gap-2 text-sm text-stone-500 py-12 justify-center">
                    <Loader2 size={16} className="animate-spin" />
                    Loading audit data...
                </div>
            ) : auditData.length === 0 ? (
                <div className="text-sm text-stone-500 py-12 text-center">
                    No closed shifts for this date range.
                </div>
            ) : (
                <>
                    {/* PERIOD TOTALS — three existing cards plus two for Bar and Kitchen */}
                    <div>
                        <h3 className="text-xs font-bold text-stone-500 uppercase tracking-wide mb-2">
                            Period Totals — {dateRange.startDate} to{" "}
                            {dateRange.endDate}
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                            <div className="bg-white rounded-lg border border-stone-200 p-4 flex items-center gap-3">
                                <div
                                    className="p-2 rounded-md"
                                    style={{ backgroundColor: "#eef7f1" }}
                                >
                                    <DollarSign
                                        size={18}
                                        style={{ color: COLORS.forest }}
                                    />
                                </div>
                                <div>
                                    <p className="text-xs text-stone-500">
                                        Total Sales
                                    </p>
                                    <p className="text-lg font-bold text-stone-800">
                                        {money(totals.totalSales)}
                                    </p>
                                </div>
                            </div>

                            <div className="bg-white rounded-lg border border-stone-200 p-4 flex items-center gap-3">
                                <div
                                    className="p-2 rounded-md"
                                    style={{
                                        backgroundColor:
                                            totals.totalVariance < 0
                                                ? "#fdecea"
                                                : "#eef7f1",
                                    }}
                                >
                                    <AlertTriangle
                                        size={18}
                                        style={{
                                            color:
                                                totals.totalVariance < 0
                                                    ? COLORS.red
                                                    : COLORS.forest,
                                        }}
                                    />
                                </div>
                                <div>
                                    <p className="text-xs text-stone-500">
                                        Total Variance
                                    </p>
                                    <p
                                        className="text-lg font-bold"
                                        style={{
                                            color:
                                                totals.totalVariance < 0
                                                    ? COLORS.red
                                                    : COLORS.forest,
                                        }}
                                    >
                                        {money(totals.totalVariance)}
                                    </p>
                                </div>
                            </div>

                            <div className="bg-white rounded-lg border border-stone-200 p-4 flex items-center gap-3">
                                <div
                                    className="p-2 rounded-md"
                                    style={{ backgroundColor: "#fdf6e3" }}
                                >
                                    <TrendingUp
                                        size={18}
                                        style={{ color: COLORS.gold }}
                                    />
                                </div>
                                <div>
                                    <p className="text-xs text-stone-500">
                                        Avg Cost of Sales % (After)
                                    </p>
                                    <p className="text-lg font-bold text-stone-800">
                                        {totals.avgCogsAfter.toFixed(1)}%
                                    </p>
                                </div>
                            </div>

                            <div className="bg-white rounded-lg border border-stone-200 p-4 flex items-center gap-3">
                                <div
                                    className="p-2 rounded-md"
                                    style={{ backgroundColor: "#e8f1f8" }}
                                >
                                    <DollarSign
                                        size={18}
                                        style={{ color: COLORS.bar }}
                                    />
                                </div>
                                <div>
                                    <p className="text-xs text-stone-500">
                                        Bar Cost of Sales
                                    </p>
                                    <p className="text-lg font-bold text-stone-800">
                                        {money(totals.totalCogsBar)}
                                    </p>
                                </div>
                            </div>

                            <div className="bg-white rounded-lg border border-stone-200 p-4 flex items-center gap-3">
                                <div
                                    className="p-2 rounded-md"
                                    style={{ backgroundColor: "#fbeee2" }}
                                >
                                    <DollarSign
                                        size={18}
                                        style={{ color: COLORS.kitchen }}
                                    />
                                </div>
                                <div>
                                    <p className="text-xs text-stone-500">
                                        Kitchen Cost of Sales
                                    </p>
                                    <p className="text-lg font-bold text-stone-800">
                                        {money(totals.totalCogsKitchen)}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* SELECTED SHIFT TOTALS */}
                    {selectedShift && (
                        <div>
                            <div className="flex items-center justify-between mb-2">
                                <h3 className="text-xs font-bold text-stone-500 uppercase tracking-wide">
                                    Selected Shift — {shiftLabel(selectedShift)}{" "}
                                    ({shiftTimeRange(selectedShift)})
                                </h3>
                                <button
                                    onClick={() => setSelectedShiftId(null)}
                                    className="text-xs text-stone-400 hover:text-stone-700 flex items-center gap-1"
                                >
                                    <X size={12} />
                                    Clear
                                </button>
                            </div>
                            <div
                                className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-lg p-4"
                                style={{
                                    backgroundColor: "#fdf6e3",
                                    border: `1px solid ${COLORS.gold}`,
                                }}
                            >
                                <div>
                                    <p className="text-xs text-stone-500">
                                        Shift Sales
                                    </p>
                                    <p className="text-lg font-bold text-stone-800">
                                        {money(selectedShift.sales)}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-stone-500">
                                        Shift Net Variance
                                    </p>
                                    <p
                                        className="text-lg font-bold"
                                        style={{
                                            color:
                                                selectedShift.variance < 0
                                                    ? COLORS.red
                                                    : COLORS.forest,
                                        }}
                                    >
                                        {money(selectedShift.variance)}
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs text-stone-500">
                                        Shift Cost of Sales % (After)
                                    </p>
                                    <p className="text-lg font-bold text-stone-800">
                                        {selectedShift.cogsPctAfter.toFixed(1)}%
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* 1. COGS Chart — before/after line */}
                    <div className="h-64 bg-white border border-stone-200 p-4 rounded-lg">
                        <h3 className="text-sm font-bold mb-2 text-stone-700">
                            Cost of Sales % by Shift
                        </h3>
                        <ResponsiveContainer width="100%" height="100%">
                            <ComposedChart
                                data={chartData}
                                onClick={handleBarClick}
                            >
                                <CartesianGrid
                                    strokeDasharray="3 3"
                                    stroke="#f0ebe1"
                                />
                                <XAxis
                                    dataKey="label"
                                    tick={{ fontSize: 11 }}
                                />
                                <YAxis unit="%" tick={{ fontSize: 11 }} />
                                <Tooltip content={<TooltipCostOfSales />} />
                                <Legend wrapperStyle={{ fontSize: 12 }} />
                                <Bar
                                    dataKey="cogsPctBefore"
                                    name="COGS % (Before)"
                                    fill={COLORS.slate}
                                    radius={[3, 3, 0, 0]}
                                    cursor="pointer"
                                    onClick={handleBarClick}
                                />
                                <Line
                                    type="monotone"
                                    dataKey="cogsPctAfter"
                                    name="COGS % (After)"
                                    stroke={COLORS.red}
                                    strokeWidth={2}
                                    dot={{ r: 3 }}
                                />
                            </ComposedChart>
                        </ResponsiveContainer>
                    </div>

                    {/* 2. Cost of Sales by Station — stacked */}
                    <div className="h-64 bg-white border border-stone-200 p-4 rounded-lg">
                        <h3 className="text-sm font-bold mb-2 text-stone-700">
                            Cost of Sales by Station ($) — Bar vs Kitchen
                        </h3>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={chartData} onClick={handleBarClick}>
                                <CartesianGrid
                                    strokeDasharray="3 3"
                                    stroke="#f0ebe1"
                                />
                                <XAxis
                                    dataKey="label"
                                    tick={{ fontSize: 11 }}
                                />
                                <YAxis tick={{ fontSize: 11 }} />
                                <Tooltip content={<TooltipStation />} />
                                <Legend wrapperStyle={{ fontSize: 12 }} />
                                <Bar
                                    dataKey="stationBarCost"
                                    name="Bar"
                                    stackId="station"
                                    fill={COLORS.bar}
                                    cursor="pointer"
                                    onClick={handleBarClick}
                                />
                                <Bar
                                    dataKey="stationKitchenCost"
                                    name="Kitchen"
                                    stackId="station"
                                    fill={COLORS.kitchen}
                                    cursor="pointer"
                                    onClick={handleBarClick}
                                />
                                <Bar
                                    dataKey="stationNeitherCost"
                                    name="Unallocated"
                                    stackId="station"
                                    fill={COLORS.neither}
                                    cursor="pointer"
                                    onClick={handleBarClick}
                                />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>

                    {/* 3. Sales Chart */}
                    <div className="h-64 bg-white border border-stone-200 p-4 rounded-lg">
                        <h3 className="text-sm font-bold mb-2 text-stone-700">
                            Sales by Shift ($)
                        </h3>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={chartData} onClick={handleBarClick}>
                                <CartesianGrid
                                    strokeDasharray="3 3"
                                    stroke="#f0ebe1"
                                />
                                <XAxis
                                    dataKey="label"
                                    tick={{ fontSize: 11 }}
                                />
                                <YAxis tick={{ fontSize: 11 }} />
                                <Tooltip content={<CustomTooltip />} />
                                <Bar
                                    dataKey="sales"
                                    name="Sales"
                                    fill={COLORS.forest}
                                    radius={[3, 3, 0, 0]}
                                    cursor="pointer"
                                    onClick={handleBarClick}
                                >
                                    {chartData.map((d, i) => (
                                        <Cell
                                            key={i}
                                            fillOpacity={
                                                selectedShiftId === d.shift_id
                                                    ? 1
                                                    : 0.85
                                            }
                                            stroke={
                                                selectedShiftId === d.shift_id
                                                    ? COLORS.gold
                                                    : "none"
                                            }
                                            strokeWidth={2}
                                        />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>

                    {/* 4. Variance Chart */}
                    <div className="h-64 bg-white border border-stone-200 p-4 rounded-lg">
                        <h3 className="text-sm font-bold mb-2 text-stone-700">
                            Variance by Shift ($)
                        </h3>
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={chartData} onClick={handleBarClick}>
                                <CartesianGrid
                                    strokeDasharray="3 3"
                                    stroke="#f0ebe1"
                                />
                                <XAxis
                                    dataKey="label"
                                    tick={{ fontSize: 11 }}
                                />
                                <YAxis tick={{ fontSize: 11 }} />
                                <Tooltip content={<CustomTooltip />} />
                                <Bar
                                    dataKey="variance"
                                    name="Variance"
                                    radius={[3, 3, 0, 0]}
                                    cursor="pointer"
                                    onClick={handleBarClick}
                                >
                                    {chartData.map((d, i) => (
                                        <Cell
                                            key={i}
                                            fill={
                                                d.variance < 0
                                                    ? COLORS.red
                                                    : COLORS.forest
                                            }
                                            fillOpacity={
                                                selectedShiftId === d.shift_id
                                                    ? 1
                                                    : 0.85
                                            }
                                            stroke={
                                                selectedShiftId === d.shift_id
                                                    ? COLORS.gold
                                                    : "none"
                                            }
                                            strokeWidth={2}
                                        />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>

                    {/* Drill-down */}
                    {selectedShift && (
                        <div className="bg-white border border-stone-200 rounded-lg overflow-hidden">
                            <div
                                className="px-4 py-3 flex items-center justify-between flex-wrap gap-2"
                                style={{ backgroundColor: "#fdf6e3" }}
                            >
                                <h3 className="font-bold text-stone-800">
                                    Breakdown for {shiftLabel(selectedShift)}
                                </h3>
                                <div className="flex gap-4 text-sm">
                                    <span className="text-stone-600">
                                        Sales:{" "}
                                        <strong>
                                            {money(selectedShift.sales)}
                                        </strong>
                                    </span>
                                    <span
                                        style={{
                                            color:
                                                selectedShift.variance < 0
                                                    ? COLORS.red
                                                    : COLORS.forest,
                                        }}
                                    >
                                        Variance:{" "}
                                        <strong>
                                            {money(selectedShift.variance)}
                                        </strong>
                                    </span>
                                    <span className="text-stone-600">
                                        COGS % After:{" "}
                                        <strong>
                                            {selectedShift.cogsPctAfter.toFixed(
                                                1,
                                            )}
                                            %
                                        </strong>
                                    </span>
                                </div>
                            </div>

                            {/* Station breakdown for selected shift */}
                            <div className="px-4 py-3 border-b border-stone-100">
                                <h4 className="text-xs font-bold text-stone-500 uppercase tracking-wide mb-2">
                                    Cost of Sales by Station
                                </h4>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    <div className="rounded-md border border-stone-200 p-3">
                                        <p className="text-xs text-stone-500">
                                            Bar
                                        </p>
                                        <p
                                            className="text-base font-bold"
                                            style={{ color: COLORS.bar }}
                                        >
                                            {money(
                                                Number(
                                                    selectedShift.itemCostBar ||
                                                    0,
                                                ) +
                                                Number(
                                                    selectedShift.wasteCostBar ||
                                                    0,
                                                ),
                                            )}
                                        </p>
                                        <p className="text-xs text-stone-500 mt-0.5">
                                            {Number(
                                                selectedShift.cogsPctBarBefore ||
                                                0,
                                            ).toFixed(1)}
                                            % of shift sales
                                        </p>
                                    </div>
                                    <div className="rounded-md border border-stone-200 p-3">
                                        <p className="text-xs text-stone-500">
                                            Kitchen
                                        </p>
                                        <p
                                            className="text-base font-bold"
                                            style={{ color: COLORS.kitchen }}
                                        >
                                            {money(
                                                Number(
                                                    selectedShift.itemCostKitchen ||
                                                    0,
                                                ) +
                                                Number(
                                                    selectedShift.wasteCostKitchen ||
                                                    0,
                                                ),
                                            )}
                                        </p>
                                        <p className="text-xs text-stone-500 mt-0.5">
                                            {Number(
                                                selectedShift.cogsPctKitchenBefore ||
                                                0,
                                            ).toFixed(1)}
                                            % of shift sales
                                        </p>
                                    </div>
                                    <div className="rounded-md border border-stone-200 p-3">
                                        <p className="text-xs text-stone-500">
                                            Unallocated
                                        </p>
                                        <p
                                            className="text-base font-bold"
                                            style={{ color: COLORS.neither }}
                                        >
                                            {money(
                                                Number(
                                                    selectedShift.itemCostNeither ||
                                                    0,
                                                ) +
                                                Number(
                                                    selectedShift.wasteCostNeither ||
                                                    0,
                                                ),
                                            )}
                                        </p>
                                        <p className="text-xs text-stone-500 mt-0.5">
                                            {Number(
                                                selectedShift.cogsPctNeitherBefore ||
                                                0,
                                            ).toFixed(1)}
                                            % of shift sales
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {/* Staff on duty */}
                            <div className="px-4 py-3 border-b border-stone-100 flex items-center gap-2 flex-wrap">
                                <Users size={14} className="text-stone-400" />
                                <span className="text-xs text-stone-500 mr-1">
                                    Staff on duty:
                                </span>
                                {selectedShift.staff_names.length > 0 ? (
                                    selectedShift.staff_names.map((name) => (
                                        <span
                                            key={name}
                                            className="text-xs bg-stone-100 text-stone-700 px-2 py-0.5 rounded-full"
                                        >
                                            {name}
                                        </span>
                                    ))
                                ) : (
                                    <span className="text-xs text-stone-400 italic">
                                        None recorded
                                    </span>
                                )}
                            </div>

                            {/* Variance table */}
                            <div className="p-4">
                                <h4 className="text-xs font-bold text-stone-500 uppercase tracking-wide mb-2">
                                    Stock Variances — What's Missing / Excess
                                </h4>

                                {selectedShift.variance_items.length === 0 ? (
                                    <p className="text-sm text-stone-400 italic py-4 text-center">
                                        No stock variances recorded for this
                                        shift.
                                    </p>
                                ) : (
                                    <table className="w-full text-sm">
                                        <thead>
                                            <tr className="text-left text-stone-500 border-b border-stone-200">
                                                <th className="py-2 pr-2 font-medium">
                                                    Product
                                                </th>
                                                <th className="py-2 px-2 font-medium text-right">
                                                    Qty Variance
                                                </th>
                                                <th className="py-2 px-2 font-medium text-right">
                                                    Unit Cost
                                                </th>
                                                <th className="py-2 pl-2 font-medium text-right">
                                                    Cost Impact
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {selectedShift.variance_items.map(
                                                (item) => {
                                                    const isShortage =
                                                        item.quantity < 0;
                                                    return (
                                                        <tr
                                                            key={
                                                                item.product_id
                                                            }
                                                            className="border-b border-stone-100 last:border-0"
                                                        >
                                                            <td className="py-2 pr-2 font-medium text-stone-800">
                                                                {
                                                                    item.product_name
                                                                }
                                                            </td>
                                                            <td
                                                                className="py-2 px-2 text-right font-semibold"
                                                                style={{
                                                                    color: isShortage
                                                                        ? COLORS.red
                                                                        : COLORS.forest,
                                                                }}
                                                            >
                                                                {isShortage
                                                                    ? "−"
                                                                    : "+"}
                                                                {Math.abs(
                                                                    item.quantity,
                                                                ).toFixed(2)}
                                                            </td>
                                                            <td className="py-2 px-2 text-right text-stone-600">
                                                                {money(
                                                                    item.unit_cost,
                                                                )}
                                                            </td>
                                                            <td
                                                                className="py-2 pl-2 text-right font-semibold"
                                                                style={{
                                                                    color: isShortage
                                                                        ? COLORS.red
                                                                        : COLORS.forest,
                                                                }}
                                                            >
                                                                {money(
                                                                    item.unit_cost *
                                                                    -1 *
                                                                    item.quantity,
                                                                )}
                                                            </td>
                                                        </tr>
                                                    );
                                                },
                                            )}
                                        </tbody>
                                        <tfoot>
                                            <tr>
                                                <td
                                                    colSpan={3}
                                                    className="py-2 pr-2 text-right text-xs text-stone-500 font-medium"
                                                >
                                                    Total
                                                </td>
                                                <td
                                                    className="py-2 pl-2 text-right font-bold"
                                                    style={{
                                                        color:
                                                            selectedShift.variance <
                                                                0
                                                                ? COLORS.red
                                                                : COLORS.forest,
                                                    }}
                                                >
                                                    {money(
                                                        selectedShift.variance,
                                                    )}
                                                </td>
                                            </tr>
                                        </tfoot>
                                    </table>
                                )}
                            </div>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}