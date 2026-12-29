import React, { useEffect, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";

/** Accountants' requests for extra days for a shop. Approving adds the days. */
export default function ExceptionRequests() {
    const [rows, setRows] = useState([]);
    const [notes, setNotes] = useState({});

    const load = async () => {
        try {
            const { data } = await axios.get(route("admin.exception-requests.index"));
            setRows(data.requests || []);
        } catch {
            toast.error("Could not load exception requests.");
        }
    };
    useEffect(() => {
        load();
    }, []);

    const decide = async (r, verb) => {
        try {
            await axios.post(route(`admin.exception-requests.${verb}`, r.id), { decision_note: notes[r.id] || null });
            toast.success(verb === "approve" ? `${r.days} days added to ${r.shop}.` : "Request denied.");
            load();
        } catch (err) {
            toast.error(err?.response?.data?.message || "Could not record that decision.");
        }
    };

    return (
        <section className="bg-white p-4 sm:p-6 rounded-xl shadow-sm border border-gray-200 space-y-3">
            <h2 className="text-lg font-bold text-gray-900">Exception requests</h2>
            {rows.length === 0 && <p className="text-sm text-gray-500">No requests waiting.</p>}
            {rows.map((r) => (
                <div key={r.id} className="rounded-lg bg-gray-50 p-3 space-y-2">
                    <p className="text-sm font-semibold text-gray-900">
                        {r.shop}: {r.days} days requested by {r.requested_by}
                    </p>
                    <p className="text-sm text-gray-700">{r.reason}</p>
                    <input
                        placeholder="Note (optional)"
                        value={notes[r.id] || ""}
                        onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })}
                        className="w-full rounded-lg border border-gray-300 p-2 text-sm"
                    />
                    <div className="flex gap-2">
                        <button onClick={() => decide(r, "approve")} className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white">Approve</button>
                        <button onClick={() => decide(r, "deny")} className="rounded-lg bg-gray-700 px-3 py-1.5 text-xs font-semibold text-white">Deny</button>
                    </div>
                </div>
            ))}
        </section>
    );
}
