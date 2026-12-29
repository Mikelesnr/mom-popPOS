import React, { useEffect } from "react";
import AuthenticatedLayout from "@/Layouts/AuthenticatedLayout";
import StaffLayout from "@/Layouts/StaffLayout";
import { Head } from "@inertiajs/react";
import { syncPortfolioToDexie } from "@/Utils/db";
import AdminDashboard from "./Dashboards/Admin";
import TechnicianDashboard from "./Dashboards/Technician";
import AccountantDashboard from "./Dashboards/Accountant";
import OwnerDashboard from "./Dashboards/Owner";
import ShopManagerDashboard from "./Dashboards/ShopManager";
import ManagerDashboard from "./Dashboards/Manger";
import CashierDashboard from "./Dashboards/Cashier";
import { syncUserToDexie } from "@/Utils/db";

// Roles whose dashboard is a till screen inside the staff shell.
const STAFF_SHELL_ROLES = ["shop_manager", "manager", "cashier", "bartender", "waiter"];

export default function Dashboard({ auth, shopId, shopType, shops, shift, shop }) {
    const [hasAttemptedFetch, setHasAttemptedFetch] = React.useState(false);

    useEffect(() => {
        const fetchAndSyncShops = async () => {
            try {
                const response = await fetch(route("get.shops"), {
                    method: "GET",
                    headers: {
                        "Content-Type": "application/json",
                        "X-CSRF-TOKEN":
                            document.querySelector('meta[name="csrf-token"]')
                                ?.content || "",
                    },
                });

                if (response.ok) {
                    const data = await response.json();
                    console.log("Full API Response:", data);
                    if (data.shops) {
                        // 1. Sync to Dexie
                        await syncPortfolioToDexie(data.shops);
                        // 2. Update localStorage
                        localStorage.setItem(
                            "cached_shops",
                            JSON.stringify(data.shops),
                        );
                        console.log("✅ Shops fetched manually via fetch API.");
                    }
                }
            } catch (error) {
                console.error("❌ Failed to fetch shops manually:", error);
            }
        };

        // --- SHOP NAME: staff never receive the owner portfolio, so this device
        // learns its own shop's name here (slips print it at the top) ---
        if (shop?.id) {
            syncPortfolioToDexie([shop]);
            localStorage.setItem("terminal_shop_name", shop.name || "");
        }

        // --- SHOP SYNC LOGIC ---
        // If props have data, sync it. If empty, attempt one manual fetch.
        if (shops && shops.length > 0) {
            syncPortfolioToDexie(shops);
            localStorage.setItem("cached_shops", JSON.stringify(shops));
        } else if (!hasAttemptedFetch) {
            setHasAttemptedFetch(true); // Prevent infinite loops
            fetchAndSyncShops();
        }

        // --- TERMINAL PROVISIONING ---
        if (shopId) {
            localStorage.setItem("terminal_shop_id", shopId);
            console.log("Terminal provisioned for Shop ID:", shopId);
        }

        if (shopType) {
            localStorage.setItem("terminal_shop_type", shopType);
            console.log("Terminal provisioned for Shop Type:", shopType);
        }

        // --- SHIFT MANAGEMENT ---
        if (shift) {
            const localShift = localStorage.getItem("terminal_shift_id");
            if (!localShift || localShift !== shift.id) {
                localStorage.setItem("terminal_shift_id", shift.id);
            }
        } else {
            localStorage.removeItem("terminal_shift_id");
        }

        // --- USER AUTH SYNC ---
        if (auth.user) {
            syncUserToDexie(auth.user);
        }
    }, [auth.user, shopId, shopType, shift, shops, hasAttemptedFetch]);

    const userRole = auth.user.role;

    const renderContent = () => {
        switch (userRole) {
            case "admin":
            case "system_staff":
                return <AdminDashboard auth={auth} />;
            case "system_technician":
                return <TechnicianDashboard auth={auth} />;
            case "system_accountant":
                return <AccountantDashboard auth={auth} />;
            case "owner":
                return <OwnerDashboard auth={auth} shops={shops || []} />;
            case "shop_manager":
                return <ShopManagerDashboard auth={auth} />;
            case "manager":
                return <ManagerDashboard auth={auth} />;
            case "cashier":
            case "bartender":
            case "waiter":
                return <CashierDashboard auth={auth} />;
            case "staff":
                return (
                    <div className="max-w-md mx-auto bg-white rounded-xl shadow-sm border border-gray-100 p-6 text-center">
                        <h3 className="text-lg font-bold text-gray-900 mb-1">
                            Attendance Terminal
                        </h3>
                        <p className="text-xs text-gray-500 mb-6">
                            Logged in as: {auth.user.name}
                        </p>
                        <div className="space-y-3">
                            <button className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-medium py-3 px-4 rounded-lg transition-colors shadow-sm">
                                Clock In for Shift
                            </button>
                            <button className="w-full bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium py-3 px-4 rounded-lg transition-colors">
                                Clock Out / Take Break
                            </button>
                        </div>
                    </div>
                );
            default:
                return (
                    <div className="bg-white overflow-hidden shadow-sm sm:rounded-lg p-6 text-center text-gray-500">
                        Unrecognized personnel role assignment. Please contact
                        system support.
                    </div>
                );
        }
    };

    // The till screens have no header or top navigation of their own: they use
    // the staff shell, which gives the whole display to selling.
    if (STAFF_SHELL_ROLES.includes(userRole)) {
        return <StaffLayout>{renderContent()}</StaffLayout>;
    }

    return (
        <AuthenticatedLayout
            user={auth.user}
            header={
                <h2 className="font-semibold text-xl text-gray-800 leading-tight">
                    {userRole.toUpperCase().replace("_", " ")} Dashboard
                </h2>
            }
        >
            <Head title="Dashboard" />
            <div className="py-6 max-w-7xl mx-auto sm:px-6 lg:px-8">
                {renderContent()}
            </div>
        </AuthenticatedLayout>
    );
}
