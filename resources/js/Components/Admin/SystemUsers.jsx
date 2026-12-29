import React, { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";

const ROLE_LABELS = {
    system_staff: "System staff",
    system_technician: "Technician",
    system_accountant: "Accountant",
    system_admin: "System admin",
};
const ASSIGNABLE = ["system_staff", "system_technician", "system_accountant"];

/**
 * Create and remove system users. A new person gets a temporary password by
 * email and must choose their own at first sign-in. Anyone can reset a forgotten
 * password from the sign-in page.
 */
export default function SystemUsers() {
    const [users, setUsers] = useState([]);
    const [form, setForm] = useState({ name: "", email: "", role: "system_staff" });
    const [saving, setSaving] = useState(false);

    const load = async () => {
        try {
            const { data } = await axios.get(route("admin.users.index"));
            setUsers(Array.isArray(data) ? data : []);
        } catch {
            toast.error("Could not load system users.");
        }
    };
    useEffect(() => {
        load();
    }, []);

    const create = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            await axios.post(route("admin.users.store"), form);
            toast.success(`${form.name} has been added. A temporary password has been emailed.`);
            setForm({ name: "", email: "", role: "system_staff" });
            load();
        } catch (err) {
            const first = err?.response?.data?.errors && Object.values(err.response.data.errors)[0];
            toast.error(first?.[0] || err?.response?.data?.message || "Could not add that user.");
        } finally {
            setSaving(false);
        }
    };

    const remove = async (u) => {
        if (!window.confirm(`Remove ${u.name} (${u.email})? They will no longer be able to sign in.`)) return;
        try {
            await axios.delete(route("admin.users.destroy", u.id));
            toast.success(`${u.name} has been removed.`);
            load();
        } catch (err) {
            toast.error(err?.response?.data?.message || "Could not remove that user.");
        }
    };

    const resetPassword = async (u) => {
        try {
            await axios.post(route("admin.users.send-password-reset", u.id));
            toast.success(`A password reset email was sent to ${u.email}.`);
        } catch (err) {
            toast.error(err?.response?.data?.message || "Could not send the reset email.");
        }
    };

    return (
        <section className="bg-white p-4 sm:p-6 rounded-xl shadow-sm border border-gray-200 space-y-4">
            <h2 className="text-lg font-bold text-gray-900">System users</h2>

            <form onSubmit={create} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input required placeholder="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="rounded-lg border border-gray-300 p-2.5 text-sm" />
                <input required type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="rounded-lg border border-gray-300 p-2.5 text-sm" />
                <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="rounded-lg border border-gray-300 p-2.5 text-sm">
                    {ASSIGNABLE.map((r) => (
                        <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                    ))}
                </select>
                <button disabled={saving} className="rounded-lg bg-[#14352E] text-white py-2.5 text-sm font-semibold disabled:opacity-50">
                    Add user
                </button>
            </form>

            <ul className="divide-y divide-gray-100">
                {users.map((u) => (
                    <li key={u.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div className="min-w-0">
                            <p className="text-sm font-semibold text-gray-900 truncate">
                                {u.name} {u.is_self && <span className="text-xs font-normal text-gray-500">(you)</span>}
                            </p>
                            <p className="text-xs text-gray-500 truncate">{u.email} · {ROLE_LABELS[u.role] || u.role}</p>
                        </div>
                        <div className="flex gap-2 shrink-0">
                            <button onClick={() => resetPassword(u)} className="rounded-lg bg-gray-100 px-3 py-1.5 text-xs font-semibold text-gray-800">
                                Send password reset
                            </button>
                            {!u.is_self && !u.is_root && (
                                <button onClick={() => remove(u)} className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white">
                                    Remove
                                </button>
                            )}
                        </div>
                    </li>
                ))}
                {users.length === 0 && <li className="py-3 text-sm text-gray-500">No system users yet.</li>}
            </ul>
        </section>
    );
}
