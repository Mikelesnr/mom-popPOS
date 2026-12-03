// Moving items between open tables, against the real Utils/db helpers.
import "fake-indexeddb/auto";
import {
    db,
    saveTableLocal,
    saveOrderItemLocal,
    moveTableItems,
    recomputeTableTotal,
} from "../../../resources/js/Utils/db";

const table = (over = {}) => ({
    id: crypto.randomUUID(), shop_id: "shop-1", shift_id: "shift-1", user_id: "u1",
    name: "T", total_amount: 0, status: "open", created_at: new Date().toISOString(), ...over,
});
const addLine = async (tableId, over = {}) => {
    const id = crypto.randomUUID();
    await saveOrderItemLocal({
        id, orderable_id: tableId, product_id: "p-castle", name: "Castle Lager",
        quantity: 2, unit_price: 2.5, subtotal: 5, metadata: { type: "unit" }, ...over,
    });
    return id;
};
const lines = (tableId) => db.order_items.where("orderable_id").equals(tableId).toArray();
const total = async (tableId) => (await db.open_tables.get(tableId)).total_amount;

let A, B;
beforeEach(async () => {
    await Promise.all([db.open_tables.clear(), db.order_items.clear()]);
    A = table({ name: "Patio 1" });
    B = table({ name: "Patio 2" });
    await saveTableLocal(A);
    await saveTableLocal(B);
});

describe("moveTableItems: whole lines", () => {
    it("moves the line to the other table, keeps its id, and updates both totals", async () => {
        const wings = await addLine(A.id, { name: "Wings", product_id: "p-w", quantity: 1, unit_price: 6, subtotal: 6 });
        const beer = await addLine(A.id);
        const other = await addLine(B.id, { name: "Gin", quantity: 1, unit_price: 3, subtotal: 3 });
        await recomputeTableTotal(A.id);
        await recomputeTableTotal(B.id);

        const res = await moveTableItems(A.id, B.id, [{ itemId: wings, quantity: 1 }], { movedBy: "manager-1" });

        expect(res.moved).toEqual([{ name: "Wings", quantity: 1 }]);
        expect(res.from).toMatchObject({ name: "Patio 1", total: 5 });
        expect(res.to).toMatchObject({ name: "Patio 2", total: 9 });
        expect(await total(A.id)).toBe(5);
        expect(await total(B.id)).toBe(9);

        const moved = await db.order_items.get(wings);
        expect(moved.orderable_id).toBe(B.id);
        expect(moved).toMatchObject({ moved_from: A.id, moved_by: "manager-1" });
        expect(moved.moved_at).toBeTruthy();
        expect((await db.order_items.get(beer)).orderable_id).toBe(A.id);
        expect((await db.order_items.get(other)).orderable_id).toBe(B.id);
    });

    it("moves several lines in one go", async () => {
        const a = await addLine(A.id);
        const b = await addLine(A.id, { name: "Chips", product_id: "p-c", quantity: 1, unit_price: 2, subtotal: 2 });
        await moveTableItems(A.id, B.id, [{ itemId: a, quantity: 2 }, { itemId: b, quantity: 1 }]);
        expect((await lines(A.id)).length).toBe(0);
        expect((await lines(B.id)).length).toBe(2);
        expect(await total(A.id)).toBe(0);
        expect(await total(B.id)).toBe(7);
    });
});

describe("moveTableItems: part of a line", () => {
    it("splits the line: the rest stays, the part moved becomes a new line on the other table", async () => {
        const id = await addLine(A.id, { quantity: 5, unit_price: 2.5, subtotal: 12.5 });
        await recomputeTableTotal(A.id);

        await moveTableItems(A.id, B.id, [{ itemId: id, quantity: 2 }]);

        const left = await db.order_items.get(id);
        expect(left).toMatchObject({ orderable_id: A.id, quantity: 3, subtotal: 7.5 });
        const [moved] = await lines(B.id);
        expect(moved.id).not.toBe(id);
        expect(moved).toMatchObject({
            name: "Castle Lager", product_id: "p-castle", quantity: 2, unit_price: 2.5,
            subtotal: 5, moved_from: A.id, synced_at: null,
        });
        expect(await total(A.id)).toBe(7.5);
        expect(await total(B.id)).toBe(5);
    });

    it("handles fractional quantities such as weighed items", async () => {
        const id = await addLine(A.id, { name: "Beef", quantity: 1.2, unit_price: 9.99, subtotal: 11.99 });
        await moveTableItems(A.id, B.id, [{ itemId: id, quantity: 0.35 }]);
        const left = await db.order_items.get(id);
        expect(left.quantity).toBe(0.85);
        expect(left.subtotal).toBe(8.49);
        const [moved] = await lines(B.id);
        expect(moved.quantity).toBe(0.35);
        expect(moved.subtotal).toBe(3.5);
    });

    it("the money still adds up: nothing is created or lost by splitting", async () => {
        const id = await addLine(A.id, { quantity: 3, unit_price: 3.33, subtotal: 9.99 });
        await recomputeTableTotal(A.id);
        const before = await total(A.id);
        await moveTableItems(A.id, B.id, [{ itemId: id, quantity: 1 }]);
        expect(Math.round(((await total(A.id)) + (await total(B.id))) * 100) / 100).toBe(before);
    });
});

describe("moveTableItems: refusing what is not valid", () => {
    it("needs two different tables and at least one item", async () => {
        const id = await addLine(A.id);
        await expect(moveTableItems(A.id, A.id, [{ itemId: id, quantity: 1 }])).rejects.toThrow(/different table/);
        await expect(moveTableItems(A.id, "", [{ itemId: id, quantity: 1 }])).rejects.toThrow(/Choose the table/);
        await expect(moveTableItems(A.id, B.id, [])).rejects.toThrow(/at least one item/);
        await expect(moveTableItems(A.id, B.id, [{ itemId: id, quantity: 0 }])).rejects.toThrow(/at least one item/);
    });

    it("both tables must still be open: a deferred or closed table was already uploaded", async () => {
        const id = await addLine(A.id);
        await db.open_tables.update(B.id, { status: "deferred" });
        await expect(moveTableItems(A.id, B.id, [{ itemId: id, quantity: 1 }])).rejects.toThrow(/still open/);
        await db.open_tables.update(B.id, { status: "open" });
        await db.open_tables.update(A.id, { status: "closed" });
        await expect(moveTableItems(A.id, B.id, [{ itemId: id, quantity: 1 }])).rejects.toThrow(/still open/);
        expect((await db.order_items.get(id)).orderable_id).toBe(A.id);
    });

    it("never across shops", async () => {
        const id = await addLine(A.id);
        const other = table({ shop_id: "shop-2", name: "Elsewhere" });
        await saveTableLocal(other);
        await expect(moveTableItems(A.id, other.id, [{ itemId: id, quantity: 1 }])).rejects.toThrow(/same shop/);
    });

    it("cannot move more than is on the table, or an item that is not on it", async () => {
        const id = await addLine(A.id, { quantity: 2 });
        await expect(moveTableItems(A.id, B.id, [{ itemId: id, quantity: 3 }])).rejects.toThrow(/only 2 of "Castle Lager"/);
        const elsewhere = await addLine(B.id);
        await expect(moveTableItems(A.id, B.id, [{ itemId: elsewhere, quantity: 1 }])).rejects.toThrow(/no longer on this table/);
        await expect(moveTableItems(A.id, B.id, [{ itemId: "nope", quantity: 1 }])).rejects.toThrow(/no longer on this table/);
    });

    it("an unknown table is reported", async () => {
        const id = await addLine(A.id);
        await expect(moveTableItems(A.id, "missing", [{ itemId: id, quantity: 1 }])).rejects.toThrow(/could not be found/);
    });

    it("is all or nothing: if one item is invalid, none of the others move", async () => {
        const good = await addLine(A.id);
        const bad = await addLine(A.id, { name: "Chips", quantity: 1, unit_price: 2, subtotal: 2 });
        await recomputeTableTotal(A.id);
        await expect(
            moveTableItems(A.id, B.id, [{ itemId: good, quantity: 2 }, { itemId: bad, quantity: 9 }]),
        ).rejects.toThrow(/only 1 of "Chips"/);
        expect((await lines(A.id)).length).toBe(2);
        expect((await lines(B.id)).length).toBe(0);
        expect(await total(A.id)).toBe(7);
    });
});

describe("recomputeTableTotal", () => {
    it("is the sum of the lines on the table", async () => {
        await addLine(A.id, { subtotal: 5 });
        await addLine(A.id, { subtotal: 1.1 });
        await addLine(A.id, { subtotal: 2.2 });
        expect(await recomputeTableTotal(A.id)).toBe(8.3);
        expect(await total(A.id)).toBe(8.3);
    });
});
