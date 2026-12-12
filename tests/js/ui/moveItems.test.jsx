// The Move Items screen in table management, driven through the real modal.

import "fake-indexeddb/auto";
import React from "react";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { __state } from "@inertiajs/react";
import { calls as toastCalls } from "react-hot-toast";
import TableDetailModal from "@/Components/Sales/Partials/TableDetailModal";
import { db, saveTableLocal, saveOrderItemLocal } from "@/Utils/db";

const user = (role) => ({ id: "m1", name: "Farai", shop_id: "shop-1", role });
const mkTable = (over = {}) => ({
    id: crypto.randomUUID(), shop_id: "shop-1", shift_id: "sh", user_id: "u1", name: "Patio 1",
    total_amount: 0, status: "open", created_at: new Date().toISOString(), ...over,
});
const addLine = async (tableId, over = {}) => {
    const id = crypto.randomUUID();
    await saveOrderItemLocal({
        id, orderable_id: tableId, product_id: "p", name: "Castle Lager", quantity: 4, unit_price: 2.5,
        subtotal: 10, metadata: { type: "unit" }, ...over,
    });
    return id;
};
const totalOf = async (id) => (await db.open_tables.get(id)).total_amount;

let from, to, beer, onClose;

beforeEach(async () => {
    toastCalls.length = 0;
    await Promise.all([db.open_tables.clear(), db.order_items.clear(), db.users.clear()]);
    await db.users.bulkPut([{ id: "u1", name: "Tendai" }, { id: "u2", name: "Chipo" }]);
    from = mkTable({ name: "Patio 1", total_amount: 16 });
    to = mkTable({ name: "Patio 2", user_id: "u2", total_amount: 3 });
    await saveTableLocal(from);
    await saveTableLocal(to);
    beer = await addLine(from.id);
    await addLine(from.id, { name: "Wings", product_id: "pw", quantity: 1, unit_price: 6, subtotal: 6 });
    await addLine(to.id, { name: "Gin", product_id: "pg", quantity: 1, unit_price: 3, subtotal: 3 });
    onClose = vi.fn();
    __state.props = { auth: { user: user("manager") } };
});
afterEach(cleanup);


// The tables to move to load from the database a moment after the item list, so
// wait for the option to exist before choosing it (a person cannot pick it earlier either).
const pickTarget = async () => {
    await screen.findByRole("option", { name: /Patio 2/ });
    fireEvent.change(screen.getByLabelText("Move them to"), { target: { value: to.id } });
};

const open = async () => {
    render(<TableDetailModal table={from} onClose={onClose} />);
    fireEvent.click(await screen.findByText("Move Items"));
    await screen.findByText("Move items to another table");
};

describe("who can see Move Items", () => {
    it.each(["manager", "shop_manager"])("a %s can, on an open table", async (role) => {
        __state.props = { auth: { user: user(role) } };
        render(<TableDetailModal table={from} onClose={onClose} />);
        expect(await screen.findByText("Move Items")).toBeTruthy();
    });

    it.each(["cashier", "waiter", "bartender", "staff"])("a %s cannot", async (role) => {
        __state.props = { auth: { user: user(role) } };
        render(<TableDetailModal table={from} onClose={onClose} />);
        await screen.findByText("Transfer Table");
        expect(screen.queryByText("Move Items")).toBeNull();
    });

    it("nobody can on a table that is no longer open (it was already uploaded)", async () => {
        render(<TableDetailModal table={{ ...from, status: "deferred" }} onClose={onClose} />);
        await screen.findByText("Transfer Table");
        expect(screen.queryByText("Move Items")).toBeNull();
    });

    it("Transfer Table is still there, unchanged", async () => {
        render(<TableDetailModal table={from} onClose={onClose} />);
        expect(await screen.findByText("Transfer Table")).toBeTruthy();
    });
});

describe("moving items", () => {
    it("lists the items on this table and the other open tables with their staff and totals", async () => {
        await open();
        expect(await screen.findByText("Castle Lager")).toBeTruthy();
        expect(screen.getByText("Wings")).toBeTruthy();
        expect(screen.getByText(/4 on this table/)).toBeTruthy();
        expect(await screen.findByText(/Patio 2 · Chipo · \$3\.00/)).toBeTruthy();
        expect(screen.queryByText(/Patio 1 ·/)).toBeNull();
    });

    it("moves part of a line to the other table and updates both totals", async () => {
        await open();
        fireEvent.click(await screen.findByLabelText(/Castle Lager/));
        const qty = await screen.findByLabelText("How many Castle Lager to move");
        expect(qty.value).toBe("4");
        fireEvent.change(qty, { target: { value: "1" } });
        await pickTarget();
        expect(await screen.findByText(/Move\s+1\s+item/)).toBeTruthy(); // the summary of what will move
        fireEvent.click(screen.getByRole("button", { name: "Move Items" }));

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(toastCalls.some((c) => c.kind === "success" && /Moved 1 item from Patio 1 to Patio 2/.test(c.msg))).toBe(true);
        expect((await db.order_items.get(beer)).quantity).toBe(3);
        const onTo = await db.order_items.where("orderable_id").equals(to.id).toArray();
        expect(onTo.map((i) => `${i.name}:${i.quantity}`).sort()).toEqual(["Castle Lager:1", "Gin:1"]);
        expect(await totalOf(from.id)).toBe(13.5);
        expect(await totalOf(to.id)).toBe(5.5);
        expect(onTo.find((i) => i.name === "Castle Lager").moved_by).toBe("m1");
    });

    it("moves a whole line and several lines at once", async () => {
        await open();
        fireEvent.click(await screen.findByLabelText(/Castle Lager/));
        fireEvent.click(screen.getByLabelText(/Wings/));
        await pickTarget();
        fireEvent.click(screen.getByRole("button", { name: "Move Items" }));
        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect((await db.order_items.where("orderable_id").equals(from.id).toArray()).length).toBe(0);
        expect((await db.order_items.where("orderable_id").equals(to.id).toArray()).length).toBe(3);
        expect(await totalOf(from.id)).toBe(0);
        expect(await totalOf(to.id)).toBe(19);
    });

    it("cannot be confirmed until an item and a table are chosen", async () => {
        await open();
        const button = () => screen.getByRole("button", { name: "Move Items" });
        expect(button().disabled).toBe(true);
        fireEvent.click(await screen.findByLabelText(/Wings/));
        expect(button().disabled).toBe(true);
        await pickTarget();
        expect(button().disabled).toBe(false);
    });

    it("never lets the quantity go above what is on the table", async () => {
        await open();
        fireEvent.click(await screen.findByLabelText(/Castle Lager/));
        const qty = await screen.findByLabelText("How many Castle Lager to move");
        fireEvent.change(qty, { target: { value: "99" } });
        expect(qty.value).toBe("4");
    });

    it("says so when there is no other open table", async () => {
        await db.open_tables.delete(to.id);
        await open();
        expect(await screen.findByText(/no other open table/i)).toBeTruthy();
    });

    it("Back returns to the table actions without changing anything", async () => {
        await open();
        fireEvent.click(await screen.findByLabelText(/Castle Lager/));
        fireEvent.click(screen.getByText("Back"));
        expect(await screen.findByText("Transfer Table")).toBeTruthy();
        expect((await db.order_items.get(beer)).orderable_id).toBe(from.id);
    });

    it("tells the manager, and changes nothing, if the other table was closed in the meantime", async () => {
        await open();
        fireEvent.click(await screen.findByLabelText(/Castle Lager/));
        await pickTarget();
        await db.open_tables.update(to.id, { status: "closed" });
        fireEvent.click(screen.getByRole("button", { name: "Move Items" }));
        await waitFor(() => expect(toastCalls.some((c) => c.kind === "error" && /still open/.test(c.msg))).toBe(true));
        expect(onClose).not.toHaveBeenCalled();
        expect((await db.order_items.get(beer)).orderable_id).toBe(from.id);
        expect(await totalOf(from.id)).toBe(16);
    });
});
