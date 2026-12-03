import React, { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import toast from "react-hot-toast";
import { db, moveTableItems } from "@/Utils/db";

const money = (n) => `$${(Number(n) || 0).toFixed(2)}`;
const isWhole = (n) => Math.abs(Number(n) - Math.round(Number(n))) < 1e-9;

/**
 * Move items from this table to another open table. For managers, when
 * something was rung up on the wrong table or too much of it was.
 * Pick the items (and how many of each), pick the table, confirm.
 */
export default function MoveTableItems({ table, movedBy, onBack, onDone }) {
    const [picked, setPicked] = useState({}); // itemId -> quantity to move
    const [targetId, setTargetId] = useState("");
    const [saving, setSaving] = useState(false);

    const items = useLiveQuery(
        () => db.order_items.where("orderable_id").equals(table.id).toArray(),
        [table.id],
    );
    const targets = useLiveQuery(
        () =>
            db.open_tables
                .filter(
                    (t) =>
                        t.shop_id === table.shop_id &&
                        t.status === "open" &&
                        t.id !== table.id,
                )
                .toArray(),
        [table.id, table.shop_id],
    );
    const users = useLiveQuery(() => db.users.toArray());
    const staffName = (id) => users?.find((u) => u.id === id)?.name || "Unknown";

    const chosen = useMemo(
        () =>
            (items || [])
                .filter((i) => Number(picked[i.id]) > 0)
                .map((i) => ({ item: i, quantity: Number(picked[i.id]) })),
        [items, picked],
    );
    const moveValue = chosen.reduce(
        (sum, c) => sum + c.quantity * (parseFloat(c.item.unit_price) || 0),
        0,
    );
    const target = (targets || []).find((t) => t.id === targetId);

    const toggle = (item) =>
        setPicked((p) => ({
            ...p,
            [item.id]: Number(p[item.id]) > 0 ? 0 : Number(item.quantity),
        }));

    const setQuantity = (item, raw) => {
        const max = Number(item.quantity);
        let qty = raw === "" ? 0 : Number(raw);
        if (Number.isNaN(qty)) qty = 0;
        qty = Math.min(Math.max(qty, 0), max);
        setPicked((p) => ({ ...p, [item.id]: qty }));
    };

    const confirm = async () => {
        setSaving(true);
        try {
            const result = await moveTableItems(
                table.id,
                targetId,
                chosen.map((c) => ({ itemId: c.item.id, quantity: c.quantity })),
                { movedBy },
            );
            const count = result.moved.length;
            toast.success(
                `Moved ${count} item${count === 1 ? "" : "s"} from ${result.from.name} to ${result.to.name}.`,
            );
            onDone();
        } catch (err) {
            toast.error(err.message || "Could not move the items.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="space-y-4">
            <h3 className="font-bold text-center">Move items to another table</h3>

            <div className="max-h-[36vh] overflow-y-auto rounded-xl border border-gray-100 divide-y divide-gray-100">
                {items === undefined ? (
                    <p className="p-3 text-sm text-gray-500">Loading…</p>
                ) : items.length === 0 ? (
                    <p className="p-3 text-sm text-gray-500">
                        There are no items on this table.
                    </p>
                ) : (
                    items.map((item) => {
                        const on = Number(picked[item.id]) > 0;
                        return (
                            <div key={item.id} className="flex items-center gap-3 p-3">
                                <input
                                    type="checkbox"
                                    id={`move-${item.id}`}
                                    checked={on}
                                    onChange={() => toggle(item)}
                                    className="h-5 w-5 shrink-0 rounded border-gray-300"
                                />
                                <label
                                    htmlFor={`move-${item.id}`}
                                    className="min-w-0 flex-1 text-sm"
                                >
                                    <span className="block font-medium text-gray-900 truncate">
                                        {item.name}
                                    </span>
                                    <span className="block text-xs text-gray-500">
                                        {Number(item.quantity)} on this table ·{" "}
                                        {money(item.unit_price)} each
                                    </span>
                                </label>
                                {on && (
                                    <input
                                        type="number"
                                        aria-label={`How many ${item.name} to move`}
                                        value={picked[item.id]}
                                        min={0}
                                        max={Number(item.quantity)}
                                        step={isWhole(item.quantity) ? 1 : 0.001}
                                        onChange={(e) => setQuantity(item, e.target.value)}
                                        className="w-20 shrink-0 rounded-lg border border-gray-300 p-2 text-center text-sm"
                                    />
                                )}
                            </div>
                        );
                    })
                )}
            </div>

            <div>
                <label
                    htmlFor="move-target"
                    className="mb-1 block text-xs font-medium uppercase tracking-wide text-gray-500"
                >
                    Move them to
                </label>
                <select
                    id="move-target"
                    value={targetId}
                    onChange={(e) => setTargetId(e.target.value)}
                    className="w-full rounded-lg border border-gray-300 p-3 text-sm"
                >
                    <option value="">Choose a table…</option>
                    {(targets || []).map((t) => (
                        <option key={t.id} value={t.id}>
                            {t.name} · {staffName(t.user_id)} · {money(t.total_amount)}
                        </option>
                    ))}
                </select>
                {targets && targets.length === 0 && (
                    <p className="mt-1 text-xs text-gray-500">
                        There is no other open table to move items to.
                    </p>
                )}
            </div>

            {chosen.length > 0 && target && (
                <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                    Move {chosen.length} item{chosen.length === 1 ? "" : "s"} (
                    {money(moveValue)}) from <b>{table.name}</b> to <b>{target.name}</b>.
                </p>
            )}

            <button
                onClick={confirm}
                disabled={saving || chosen.length === 0 || !targetId}
                className="w-full rounded-lg bg-emerald-600 p-3 font-bold text-white disabled:bg-gray-300 disabled:text-gray-500"
            >
                {saving ? "Moving…" : "Move Items"}
            </button>
            <button onClick={onBack} className="w-full font-medium text-gray-500">
                Back
            </button>
        </div>
    );
}
