import React from "react";
import ShopSubscriptions from "@/Components/Admin/ShopSubscriptions";
import SystemUsers from "@/Components/Admin/SystemUsers";
import ExceptionRequests from "@/Components/Admin/ExceptionRequests";
import { Users, PackageSearch, Settings2 } from "lucide-react";

export default function Admin({ auth }) {
    const isAdmin = auth?.user?.role === "admin";

    return (
        <div className="space-y-6">
            <ShopSubscriptions auth={auth} />

            {isAdmin && (
                <>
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
                                Audit, modify, or provision cross-tenant system
                                profile access.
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
                                Live telemetry, error flags, and secure
                                operation trails.
                            </p>
                        </div>
                    </div>

                    <div className="space-y-6 mt-6">
                        <ExceptionRequests />
                        <SystemUsers />
                    </div>
                </>
            )}
        </div>
    );
}
