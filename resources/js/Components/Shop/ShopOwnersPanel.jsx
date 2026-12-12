import React, { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import {
    Users,
    Plus,
    X,
    Loader2,
    Trash2,
    UserPlus,
    Mail,
} from "lucide-react";

export default function ShopOwnersPanel({ shop }) {
    const [open, setOpen] = useState(false);
    const [owners, setOwners] = useState([]);
    const [loading, setLoading] = useState(false);
    const [busyUserId, setBusyUserId] = useState(null);

    // Add-owner mode
    const [showAdd, setShowAdd] = useState(false);
    const [mode, setMode] = useState("existing"); // "existing" | "new"
    const [existingUsers, setExistingUsers] = useState([]);
    const [selectedUserId, setSelectedUserId] = useState("");
    const [search, setSearch] = useState("");
    const [newOwner, setNewOwner] = useState({ name: "", email: "" });
    const [saving, setSaving] = useState(false);

    const loadOwners = async () => {
        setLoading(true);
        try {
            const { data } = await axios.get(
                route("shops.owners.index", shop.id),
            );
            setOwners(Array.isArray(data) ? data : []);
        } catch {
            toast.error("Could not load owners.");
        } finally {
            setLoading(false);
        }
    };

    const loadExistingUsers = async () => {
        try {
            const { data } = await axios.get(
                route("shops.owner-candidates", shop.id),
            );
            setExistingUsers(Array.isArray(data) ? data : []);
        } catch {
            // Not fatal — the "create new" mode still works.
        }
    };

    useEffect(() => {
        if (open) loadOwners();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, shop.id]);

    useEffect(() => {
        if (showAdd && mode === "existing") loadExistingUsers();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [showAdd, mode]);

    const resetAdd = () => {
        setShowAdd(false);
        setMode("existing");
        setSelectedUserId("");
        setSearch("");
        setNewOwner({ name: "", email: "" });
    };

    const addExisting = async () => {
        if (!selectedUserId) return toast.error("Pick a user first.");
        setSaving(true);
        try {
            await axios.post(route("shops.owners.store", shop.id), {
                user_id: selectedUserId,
            });
            toast.success("Owner added.");
            resetAdd();
            await loadOwners();
        } catch (err) {
            toast.error(
                err?.response?.data?.message || "Could not add owner.",
            );
        } finally {
            setSaving(false);
        }
    };

    const addNew = async () => {
        if (!newOwner.name.trim() || !newOwner.email.trim()) {
            return toast.error("Name and email are required.");
        }
        setSaving(true);
        try {
            await axios.post(route("shops.owners.store", shop.id), {
                name: newOwner.name.trim(),
                email: newOwner.email.trim().toLowerCase(),
            });
            toast.success(
                "Owner invited. They'll get an email to set their password.",
            );
            resetAdd();
            await loadOwners();
        } catch (err) {
            toast.error(
                err?.response?.data?.message ||
                err?.response?.data?.errors?.email?.[0] ||
                "Could not create owner.",
            );
        } finally {
            setSaving(false);
        }
    };

    const removeOwner = async (owner) => {
        if (
            !window.confirm(
                `Remove ${owner.name} as an owner of ${shop.name}? They will keep their account but lose access to this shop.`,
            )
        ) {
            return;
        }
        setBusyUserId(owner.id);
        try {
            await axios.delete(
                route("shops.owners.destroy", {
                    shop: shop.id,
                    user: owner.id,
                }),
            );
            toast.success("Owner removed.");
            await loadOwners();
        } catch (err) {
            toast.error(
                err?.response?.data?.message || "Could not remove owner.",
            );
        } finally {
            setBusyUserId(null);
        }
    };

    const filteredUsers = existingUsers.filter((u) => {
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return (
            u.name.toLowerCase().includes(q) ||
            (u.email || "").toLowerCase().includes(q)
        );
    });

    return (
        <div className="mt-3 border-t border-gray-100 pt-3">
            <button
                onClick={() => setOpen((v) => !v)}
                className="flex items-center gap-2 text-sm font-medium text-gray-700 hover:text-gray-900"
            >
                <Users className="w-4 h-4" />
                Owners of {shop.name}
                <span className="ml-auto text-xs text-gray-400">
                    {open ? "Hide" : "Show"}
                </span>
            </button>

            {open && (
                <div className="mt-3 space-y-2">
                    {loading ? (
                        <div className="flex items-center gap-2 text-sm text-gray-500 py-3">
                            <Loader2 className="w-4 h-4 animate-spin" />
                            Loading owners…
                        </div>
                    ) : (
                        <>
                            {owners.length === 0 ? (
                                <p className="text-xs text-gray-500 italic py-2">
                                    No owners on record.
                                </p>
                            ) : (
                                <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
                                    {owners.map((owner) => (
                                        <li
                                            key={owner.id}
                                            className="flex items-center gap-3 px-3 py-2"
                                        >
                                            <div className="w-8 h-8 rounded-full bg-stone-100 flex items-center justify-center text-stone-500 text-xs font-semibold">
                                                {owner.name
                                                    .split(" ")
                                                    .map((p) => p[0])
                                                    .join("")
                                                    .slice(0, 2)
                                                    .toUpperCase()}
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <p className="text-sm font-medium text-gray-900 truncate">
                                                    {owner.name}
                                                </p>
                                                <p className="text-xs text-gray-500 truncate flex items-center gap-1">
                                                    <Mail className="w-3 h-3" />
                                                    {owner.email}
                                                </p>
                                            </div>
                                            <button
                                                onClick={() =>
                                                    removeOwner(owner)
                                                }
                                                disabled={
                                                    busyUserId === owner.id
                                                }
                                                title="Remove owner"
                                                className="p-1.5 text-red-500 hover:text-red-700 disabled:opacity-40"
                                            >
                                                {busyUserId === owner.id ? (
                                                    <Loader2 className="w-4 h-4 animate-spin" />
                                                ) : (
                                                    <Trash2 className="w-4 h-4" />
                                                )}
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}

                            {!showAdd ? (
                                <button
                                    onClick={() => setShowAdd(true)}
                                    className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 hover:text-emerald-800 px-2 py-1"
                                >
                                    <Plus className="w-3 h-3" />
                                    Add owner
                                </button>
                            ) : (
                                <div className="rounded-lg border border-gray-200 bg-stone-50 p-3 space-y-3">
                                    <div className="flex items-center justify-between">
                                        <p className="text-xs font-semibold text-gray-700 uppercase tracking-wide">
                                            Add owner
                                        </p>
                                        <button
                                            onClick={resetAdd}
                                            className="text-gray-400 hover:text-gray-600"
                                        >
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>

                                    <div className="flex gap-1 bg-white border border-gray-200 rounded-lg p-1">
                                        <button
                                            onClick={() =>
                                                setMode("existing")
                                            }
                                            className={`flex-1 text-xs font-medium px-2 py-1.5 rounded-md ${mode === "existing"
                                                ? "bg-gray-100 text-gray-900"
                                                : "text-gray-600 hover:text-gray-800"
                                                }`}
                                        >
                                            Existing user
                                        </button>
                                        <button
                                            onClick={() => setMode("new")}
                                            className={`flex-1 text-xs font-medium px-2 py-1.5 rounded-md ${mode === "new"
                                                ? "bg-gray-100 text-gray-900"
                                                : "text-gray-600 hover:text-gray-800"
                                                }`}
                                        >
                                            New person
                                        </button>
                                    </div>

                                    {mode === "existing" ? (
                                        <>
                                            <input
                                                value={search}
                                                onChange={(e) =>
                                                    setSearch(e.target.value)
                                                }
                                                placeholder="Search by name or email…"
                                                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                                            />
                                            <div className="max-h-48 overflow-y-auto rounded-md border border-gray-200 bg-white">
                                                {filteredUsers.length === 0 ? (
                                                    <p className="text-xs text-gray-500 italic px-3 py-2">
                                                        No matching users.
                                                    </p>
                                                ) : (
                                                    filteredUsers.map((u) => (
                                                        <button
                                                            key={u.id}
                                                            onClick={() =>
                                                                setSelectedUserId(
                                                                    u.id,
                                                                )
                                                            }
                                                            className={`w-full text-left px-3 py-2 text-sm border-b border-gray-100 last:border-0 ${selectedUserId ===
                                                                u.id
                                                                ? "bg-emerald-50"
                                                                : "hover:bg-gray-50"
                                                                }`}
                                                        >
                                                            <p className="font-medium text-gray-900">
                                                                {u.name}
                                                            </p>
                                                            <p className="text-xs text-gray-500">
                                                                {u.email}
                                                            </p>
                                                        </button>
                                                    ))
                                                )}
                                            </div>
                                            <button
                                                onClick={addExisting}
                                                disabled={
                                                    saving || !selectedUserId
                                                }
                                                className="inline-flex items-center gap-1.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 px-3 py-2 rounded-lg disabled:opacity-50"
                                            >
                                                {saving ? (
                                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                ) : (
                                                    <UserPlus className="w-3.5 h-3.5" />
                                                )}
                                                Add as owner
                                            </button>
                                        </>
                                    ) : (
                                        <>
                                            <div>
                                                <label className="block text-xs font-medium text-gray-700 mb-1">
                                                    Full name
                                                </label>
                                                <input
                                                    value={newOwner.name}
                                                    onChange={(e) =>
                                                        setNewOwner((p) => ({
                                                            ...p,
                                                            name: e.target
                                                                .value,
                                                        }))
                                                    }
                                                    placeholder="e.g. Tapiwa Moyo"
                                                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-medium text-gray-700 mb-1">
                                                    Email
                                                </label>
                                                <input
                                                    type="email"
                                                    value={newOwner.email}
                                                    onChange={(e) =>
                                                        setNewOwner((p) => ({
                                                            ...p,
                                                            email: e.target
                                                                .value,
                                                        }))
                                                    }
                                                    placeholder="name@example.com"
                                                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
                                                />
                                            </div>
                                            <p className="text-xs text-gray-500">
                                                They'll receive an email
                                                inviting them to set their
                                                password. You won't see or set
                                                their password.
                                            </p>
                                            <button
                                                onClick={addNew}
                                                disabled={
                                                    saving ||
                                                    !newOwner.name.trim() ||
                                                    !newOwner.email.trim()
                                                }
                                                className="inline-flex items-center gap-1.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 px-3 py-2 rounded-lg disabled:opacity-50"
                                            >
                                                {saving ? (
                                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                ) : (
                                                    <UserPlus className="w-3.5 h-3.5" />
                                                )}
                                                Create owner & invite
                                            </button>
                                        </>
                                    )}
                                </div>
                            )}
                        </>
                    )}
                </div>
            )}
        </div>
    );
}