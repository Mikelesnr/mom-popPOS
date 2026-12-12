import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { Plus, User, Loader2, KeyRound, Mail, Trash2 } from "lucide-react";
import StaffCreateForm from "./StaffCreateForm";

export default function StaffList({ authRole, shopId, shopType }) {
    const [staff, setStaff] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showCreate, setShowCreate] = useState(false);
    const [busyUserId, setBusyUserId] = useState(null);

    const load = async () => {
        setLoading(true);
        try {
            const { data } = await axios.get(route("staff.index"), {
                params: { shop_id: shopId },
            });
            setStaff(Array.isArray(data) ? data : []);
        } catch {
            toast.error("Could not load staff.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (shopId) load();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [shopId]);

    // Which roles can *I* touch? Mirrors the server.
    const assignableRoles = useMemo(() => {
        if (authRole === "owner") {
            return ["shop_manager", "manager", "cashier", "staff", "bartender", "waiter"];
        }
        if (authRole === "shop_manager") {
            return ["manager", "cashier", "staff", "bartender", "waiter"];
        }
        if (authRole === "manager") {
            return ["cashier", "staff", "bartender", "waiter"];
        }
        return [];
    }, [authRole]);

    const canManage = (member) => assignableRoles.includes(member.role);

    const resetPin = async (member) => {
        const pin = window.prompt(`New 4-digit PIN for ${member.name}:`);
        if (!pin) return;
        if (!/^\d{4}$/.test(pin)) {
            toast.error("PIN must be 4 digits.");
            return;
        }
        setBusyUserId(member.id);
        try {
            await axios.post(route("staff.reset-pin", member.id), { pin });
            toast.success(`PIN reset for ${member.name}.`);
            load();
        } catch (err) {
            toast.error(err?.response?.data?.message || "Could not reset PIN.");
        } finally {
            setBusyUserId(null);
        }
    };

    const sendPasswordReset = async (member) => {
        setBusyUserId(member.id);
        try {
            await axios.post(route("staff.send-password-reset", member.id));
            toast.success(`Reset link sent to ${member.email}.`);
        } catch (err) {
            toast.error(err?.response?.data?.message || "Could not send reset.");
        } finally {
            setBusyUserId(null);
        }
    };

    const remove = async (member) => {
        if (!window.confirm(`Remove ${member.name} from this shop?`)) return;
        setBusyUserId(member.id);
        try {
            await axios.delete(route("staff.destroy", member.id));
            toast.success("Staff member removed.");
            load();
        } catch (err) {
            toast.error(err?.response?.data?.message || "Could not remove.");
        } finally {
            setBusyUserId(null);
        }
    };

    return (
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
                <div>
                    <h2 className="text-lg font-bold text-gray-900">Staff</h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                        Manage your team. Only staff at or below your level can be created or edited.
                    </p>
                </div>
                <button
                    onClick={() => setShowCreate((v) => !v)}
                    className="inline-flex items-center gap-1.5 bg-emerald-600 text-white px-4 py-2 rounded-lg hover:bg-emerald-700 transition text-sm font-medium shadow-sm"
                >
                    {showCreate ? "Cancel" : (
                        <>
                            <Plus className="w-4 h-4" /> Add staff
                        </>
                    )}
                </button>
            </div>

            {showCreate && (
                <div className="mb-4 p-4 bg-gray-50 rounded-lg border border-gray-100">
                    <StaffCreateForm
                        authRole={authRole}
                        shopType={shopType}
                        shopId={shopId}
                        onCreated={() => {
                            setShowCreate(false);
                            load();
                        }}
                    />
                </div>
            )}

            {loading ? (
                <div className="flex items-center gap-2 text-sm text-gray-500 py-8 justify-center">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading staff…
                </div>
            ) : staff.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-8">
                    No staff yet. Click "Add staff" to create the first one.
                </p>
            ) : (
                <div className="divide-y divide-gray-100">
                    {staff.map((member) => {
                        const busy = busyUserId === member.id;
                        const manageable = canManage(member);
                        return (
                            <div key={member.id} className="py-3 flex items-center gap-3">
                                <div className="w-9 h-9 rounded-full bg-stone-100 flex items-center justify-center text-stone-500">
                                    <User className="w-4 h-4" />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="font-medium text-stone-900 truncate">{member.name}</p>
                                    <p className="text-xs text-stone-500 truncate">
                                        {member.role} · {member.email || "No email"}
                                        {member.has_pin && " · PIN set"}
                                    </p>
                                </div>
                                {manageable && (
                                    <div className="flex items-center gap-1 shrink-0">
                                        <button
                                            onClick={() => resetPin(member)}
                                            disabled={busy}
                                            title="Reset PIN"
                                            className="p-2 text-stone-500 hover:text-stone-800 disabled:opacity-40"
                                        >
                                            <KeyRound className="w-4 h-4" />
                                        </button>
                                        {member.email && (
                                            <button
                                                onClick={() => sendPasswordReset(member)}
                                                disabled={busy}
                                                title="Send password reset email"
                                                className="p-2 text-stone-500 hover:text-stone-800 disabled:opacity-40"
                                            >
                                                <Mail className="w-4 h-4" />
                                            </button>
                                        )}
                                        <button
                                            onClick={() => remove(member)}
                                            disabled={busy}
                                            title="Remove"
                                            className="p-2 text-red-500 hover:text-red-700 disabled:opacity-40"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}