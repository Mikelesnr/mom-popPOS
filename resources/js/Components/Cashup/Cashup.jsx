import React, { useEffect, useState, useCallback } from "react";
import { Head } from "@inertiajs/react";
import {
    Lock,
    Clock3,
    RefreshCw,
    MessageCircle,
} from "lucide-react";
import { useCashupData } from "./useCashupData";
import { formatShiftDate } from "./helpers";
import { ShopTotalsCard } from "./ShopTotalsCard";
import { BlindReconciliationCard } from "./BlindReconciliationCard";
import { ExpensesCard } from "./ExpensesCard";
import { WasteLogsCard } from "./WasteLogsCard";
import { StaffXSlipsCard } from "./StaffXSlipsCard";
import { UnpaidTablesCard } from "./UnpaidTablesCard";
import { VoidedTablesCard } from "./VoidedTablesCard";
import { ShiftHistoryCard } from "./ShiftHistoryCard";
import { CashupReceipts } from "./CashupReceipts";
import { toast } from "react-hot-toast";
import {
    getCachedLicense,
    refreshPaidStatus,
    EXPIRING_SOON_DAYS,
} from "@/Components/Audit/LicenseStatus";

const WHATSAPP_URL = "https://wa.me/263773270659";

function LicenseBanner({ license }) {
    if (!license) return null;

    // Unpaid — hard lock banner
    if (license.paid_status === false) {
        return (
            <div className="mx-6 mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 flex items-start gap-3">
                <Lock className="w-5 h-5 text-red-600 mt-0.5 shrink-0" />
                <div className="text-sm flex-1">
                    <p className="font-semibold text-red-900">
                        Your license isn't active.
                    </p>
                    <p className="text-red-800 mt-0.5">
                        Cashup totals are shown, and the shift can still be
                        closed. Individual staff slips, waste details, voided
                        tables, and reconciliation breakdowns are hidden until
                        it's renewed.
                    </p>
                    <a
                        href={WHATSAPP_URL}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 mt-2 text-xs font-semibold text-red-900 underline"
                    >
                        <MessageCircle className="w-3 h-3" />
                        Renew on WhatsApp
                    </a>
                </div>
            </div>
        );
    }

    // Paid but expiring soon — soft warning banner
    const days = license.days_remaining;
    if (
        license.paid_status === true &&
        typeof days === "number" &&
        days >= 0 &&
        days <= EXPIRING_SOON_DAYS
    ) {
        return (
            <div className="mx-6 mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 flex items-start gap-3">
                <Clock3 className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />
                <div className="text-sm flex-1">
                    <p className="font-semibold text-amber-900">
                        {days === 0
                            ? "Your license expires today."
                            : `Your license expires in ${days} day${days === 1 ? "" : "s"}.`}
                    </p>
                    <p className="text-amber-800 mt-0.5">
                        Cashup and analytics will lock when it lapses.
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
        );
    }

    return null;
}

export default function Cashup({ shiftId: propShiftId }) {
    const currentShiftId = localStorage.getItem("terminal_shift_id");

    const {
        setShiftId,
        activeTab,
        setActiveTab,
        data,
        loading,
        loadError,
        isOpen,
        history,
        historyLoading,
        historyPage,
        setHistoryPage,
        totalHistoryPages,
        counts,
        setCounts,
        productNameLookup,
        isClosing,
        closeError,
        handleCloseShift,
        closeTable,
        printTarget,
        setPrintTarget,
        printRef,
        shopTotal,
        totalExpenses,
        voidedTablesList,
        groupedShopItems,
        staffItemsByUser,
    } = useCashupData(propShiftId);

    const [license, setLicense] = useState(() => getCachedLicense());
    const [refreshingLicense, setRefreshingLicense] = useState(false);

    const shopId =
        data?.shift?.shop_id ||
        localStorage.getItem("terminal_shop_id");

    const refreshLicense = useCallback(async () => {
        if (!shopId) return;
        setRefreshingLicense(true);
        try {
            const fresh = await refreshPaidStatus(shopId);
            if (fresh) {
                setLicense({
                    paid_status: fresh.paid_status,
                    expires_at: fresh.expires_at ?? null,
                    days_remaining: fresh.days_remaining ?? null,
                    refreshed_at: new Date().toISOString(),
                });
            }
        } finally {
            setRefreshingLicense(false);
        }
    }, [shopId]);

    useEffect(() => {
        refreshLicense();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [shopId]);

    // Fail-open: no license row cached and none fetched yet = paid (matches
    // LicenseController::status which treats missing rows as grace period).
    const isPaid = license ? license.paid_status === true : true;
    const isExpiringSoon =
        isPaid &&
        license &&
        typeof license.days_remaining === "number" &&
        license.days_remaining >= 0 &&
        license.days_remaining <= EXPIRING_SOON_DAYS;

    return (
        <div className="min-h-screen bg-stone-50">
            <Head title={data ? `Cashup - ${data.shop_name}` : "Cashup"} />
            <div className="print:hidden">
                {/* Header */}
                <header className="bg-[#14352E] text-stone-50 px-6 py-6 flex items-center justify-between">
                    <div>
                        <p className="text-xs uppercase tracking-widest text-emerald-300/80 mb-1">
                            Cashup
                        </p>
                        <h1 className="text-2xl font-bold">
                            {data ? data.shop_name : "No Active Shift"}
                        </h1>
                        <p className="text-sm text-stone-300 mt-1">
                            {data
                                ? formatShiftDate(data.shift.created_at)
                                : "Select a shift from history, or open a new one from the dashboard"}
                        </p>
                    </div>
                    <div className="flex items-center gap-3">
                        <button
                            onClick={refreshLicense}
                            disabled={refreshingLicense || !shopId}
                            title="Refresh license status"
                            className="p-2 rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-40 transition-colors"
                        >
                            <RefreshCw
                                className={`w-4 h-4 ${refreshingLicense ? "animate-spin" : ""}`}
                            />
                        </button>
                        {data && (
                            <span
                                className={`px-3 py-1 rounded-full text-sm font-semibold ${isOpen
                                        ? "bg-emerald-400/20 text-emerald-300 ring-1 ring-emerald-400/40"
                                        : "bg-stone-500/20 text-stone-300 ring-1 ring-stone-400/30"
                                    }`}
                            >
                                {isOpen ? "Shift Open" : "Shift Closed"}
                            </span>
                        )}
                    </div>
                </header>

                {/* License banner — hard lock or expiring warning */}
                <LicenseBanner license={license} />

                {/* Tabs */}
                <div className="px-6 pt-5">
                    <div className="inline-flex rounded-lg border border-stone-200 bg-white p-1">
                        <button
                            onClick={() => {
                                if (currentShiftId) {
                                    setShiftId(currentShiftId);
                                } else {
                                    toast.error(
                                        "No current shift found in local storage",
                                    );
                                }
                                setActiveTab("current");
                            }}
                            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${activeTab === "current"
                                    ? "bg-[#14352E] text-white"
                                    : "text-stone-600 hover:text-stone-900"
                                }`}
                        >
                            Current Shift
                        </button>

                        <button
                            onClick={() => setActiveTab("history")}
                            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${activeTab === "history"
                                    ? "bg-[#14352E] text-white"
                                    : "text-stone-600 hover:text-stone-900"
                                }`}
                        >
                            Shift History
                        </button>
                    </div>
                </div>

                {/* ---- Current Shift States ---- */}
                {activeTab === "current" && loading && (
                    <div className="p-10 text-center text-stone-500">
                        Loading cashup session…
                    </div>
                )}

                {activeTab === "current" && !loading && loadError && (
                    <div className="p-10 text-center text-red-600">
                        {loadError}
                    </div>
                )}

                {activeTab === "current" && !loading && !loadError && !data && (
                    <div className="p-10 text-center">
                        <p className="text-stone-500 mb-4">
                            No shift is currently open for this shop.
                        </p>
                        <button
                            onClick={() => setActiveTab("history")}
                            className="px-4 py-2 rounded-md bg-[#14352E] text-white text-sm font-medium"
                        >
                            View Shift History
                        </button>
                    </div>
                )}

                {activeTab === "current" && !loading && !loadError && data && (
                    <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
                        <div className="lg:col-span-1 space-y-6">
                            <ShopTotalsCard
                                data={data}
                                shopTotal={shopTotal}
                                onPrintShop={() =>
                                    setPrintTarget({ type: "shop" })
                                }
                            />
                            {isPaid ? (
                                <BlindReconciliationCard
                                    data={data}
                                    isOpen={isOpen}
                                    counts={counts}
                                    setCounts={setCounts}
                                    closeError={closeError}
                                    isClosing={isClosing}
                                    onCloseShift={handleCloseShift}
                                />
                            ) : (
                                <LockedReconciliationCard
                                    isOpen={isOpen}
                                    isClosing={isClosing}
                                    closeError={closeError}
                                    onCloseShift={handleCloseShift}
                                />
                            )}
                            <ExpensesCard
                                expenses={data.shift.expenses}
                                totalExpenses={totalExpenses}
                            />
                            {isPaid && (
                                <WasteLogsCard
                                    wasteLogs={data.shift.waste_logs}
                                    onPrintWaste={() =>
                                        setPrintTarget({ type: "waste" })
                                    }
                                />
                            )}
                        </div>
                        <div className="lg:col-span-2 space-y-6">
                            {isPaid ? (
                                <StaffXSlipsCard
                                    totalsByStaff={
                                        data.summary.totals_by_staff
                                    }
                                    deferredTables={
                                        data.summary.deferred_tables
                                    }
                                    onPrintStaff={(userId) =>
                                        setPrintTarget({
                                            type: "staff",
                                            id: userId,
                                        })
                                    }
                                />
                            ) : (
                                <LockedCard
                                    title="Staff X-Slips"
                                    message="Individual staff payout slips are hidden until the license is renewed."
                                />
                            )}

                            {isPaid && (
                                <UnpaidTablesCard
                                    deferredTables={
                                        data.summary?.deferred_tables || []
                                    }
                                    onPrintTable={(tableId) =>
                                        setPrintTarget({
                                            type: "table",
                                            id: tableId,
                                        })
                                    }
                                    onCloseTable={closeTable}
                                />
                            )}

                            {isPaid && (
                                <VoidedTablesCard
                                    voidedTablesList={voidedTablesList}
                                />
                            )}
                        </div>
                    </div>
                )}

                {/* ---- Shift History ---- */}
                {activeTab === "history" && (
                    <div className="p-6">
                        {isPaid ? (
                            <ShiftHistoryCard
                                history={history}
                                historyLoading={historyLoading}
                                historyPage={historyPage}
                                setHistoryPage={setHistoryPage}
                                totalHistoryPages={totalHistoryPages}
                                onSelectShift={(id) => {
                                    setShiftId(id);
                                    setActiveTab("current");
                                }}
                            />
                        ) : (
                            <LockedCard
                                title="Shift History"
                                message="Past shift records are hidden until the license is renewed."
                                fullWidth
                            />
                        )}
                    </div>
                )}
            </div>

            <CashupReceipts
                data={data}
                printTarget={printTarget}
                printRef={printRef}
                groupedShopItems={groupedShopItems}
                staffItemsByUser={staffItemsByUser}
            />
        </div>
    );
}

/**
 * Replacement for BlindReconciliationCard when the license is inactive.
 * Keeps the "Confirm & Close Shift" action — closing a shift must always
 * be possible, or open shifts accumulate forever — but hides the payment
 * breakdown so the analytics gating is real.
 */
function LockedReconciliationCard({
    isOpen,
    isClosing,
    closeError,
    onCloseShift,
}) {
    if (!isOpen) {
        return (
            <section className="bg-white p-5 rounded-lg border border-stone-200 shadow-sm">
                <h2 className="font-bold text-stone-900 mb-1">
                    Finalized Reconciliation
                </h2>
                <p className="text-xs text-stone-500">
                    This shift is already closed.
                </p>
            </section>
        );
    }

    return (
        <section className="bg-white p-5 rounded-lg border border-stone-200 shadow-sm">
            <div className="flex items-center gap-2 mb-2">
                <Lock className="w-4 h-4 text-stone-400" />
                <h2 className="font-bold text-stone-900">
                    Shift Reconciliation
                </h2>
            </div>
            <p className="text-xs text-stone-500 mb-4">
                Reconciliation details are hidden until the license is renewed.
                You can still close the shift — the totals are recorded
                server-side.
            </p>

            {closeError && (
                <p className="text-red-600 text-sm mb-3">{closeError}</p>
            )}

            <button
                onClick={onCloseShift}
                disabled={isClosing}
                className="w-full bg-[#14352E] hover:bg-[#0f2921] disabled:opacity-60 text-white font-bold py-3 rounded-md transition-colors"
            >
                {isClosing ? "Processing…" : "Confirm & Close Shift"}
            </button>
        </section>
    );
}

function LockedCard({ title, message, fullWidth = false }) {
    return (
        <section
            className={`bg-white p-5 rounded-lg border border-stone-200 shadow-sm ${fullWidth ? "" : ""
                }`}
        >
            <div className="flex items-center gap-2 mb-2">
                <Lock className="w-4 h-4 text-stone-400" />
                <h2 className="font-bold text-stone-900">{title}</h2>
            </div>
            <p className="text-xs text-stone-500">{message}</p>
        </section>
    );
}