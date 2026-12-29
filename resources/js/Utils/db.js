import Dexie from "dexie";
import { handleSyncError } from "./SyncUtils";

// Initialize the database
export const db = new Dexie("MomnPopPWA");

/**
 * VERSION 6 SCHEMA
 * 1. Added 'metadata.type' index to order_items for fast report generation.
 * 2. Standardized indexes across all stores.
 */
db.version(11).stores({
    catalogs: "shop_id",
    orders: "id, shop_id, shift_id, user_id, status, created_at, synced_at",
    open_tables:
        "id, shop_id, shift_id, user_id, status, created_at, synced_at",
    order_items: "id, orderable_id, product_id, placed, synced_at, metadata",
    categories: "id, shop_id, name",
    units: "id, name, type",
    stock_counts: "product_id, quantity_total_base_units, created_at",
    temp_stock_adds: "product_id, added_quantity, created_at",
    shops: "id, name, shop_type",
    shop_owners: "id, shop_id, user_id",
    users: "id, name, role",
    payment_methods: "id, name, slug",
});

/**
 * Reconcile the flat categories / units tables against an authoritative
 * server list. Anything local that the server no longer returns is removed,
 * so deleted categories don't linger in the ProductForm / RecipesManager
 * selectors. Then upserts everything the server did return.
 *
 * @param {Array} serverCategories  — [{ id, name, slug?, is_bar?, is_kitchen?, shop_id? }]
 * @param {Array} serverUnits       — [{ id, name, type }]  (optional)
 * @param {string} shopId           — the shop these categories belong to
 */
const reconcileCategoriesAndUnits = async (serverCategories, serverUnits, shopId) => {
    if (Array.isArray(serverCategories)) {
        const serverIds = new Set(serverCategories.map((c) => c.id));
        const localCats = await db.categories.toArray();
        // Only touch categories for THIS shop; other shops' rows must survive.
        const stale = localCats
            .filter((c) => c.shop_id === shopId && !serverIds.has(c.id))
            .map((c) => c.id);
        if (stale.length > 0) {
            await db.categories.bulkDelete(stale);
            console.log(`🗑️ Removed ${stale.length} stale categories from Dexie`);
        }
        if (serverCategories.length > 0) {
            await db.categories.bulkPut(
                serverCategories.map((c) => ({
                    id: c.id,
                    shop_id: shopId,
                    name: c.name,
                    slug: c.slug,
                    is_bar: !!c.is_bar,
                    is_kitchen: !!c.is_kitchen,
                })),
            );
        }
    }

    if (Array.isArray(serverUnits)) {
        const serverUnitIds = new Set(serverUnits.map((u) => u.id));
        const localUnits = await db.units.toArray();
        const staleUnits = localUnits
            .filter((u) => !serverUnitIds.has(u.id))
            .map((u) => u.id);
        if (staleUnits.length > 0) {
            await db.units.bulkDelete(staleUnits);
            console.log(`🗑️ Removed ${staleUnits.length} stale units from Dexie`);
        }
        if (serverUnits.length > 0) {
            await db.units.bulkPut(
                serverUnits.map((u) => ({
                    id: u.id,
                    name: u.name,
                    type: u.type || null,
                })),
            );
        }
    }
};


// ==========================================================================
// 1. SESSION DATA: users, shops, payment methods and the menu
// ==========================================================================
//
// What the till needs on this device to sell: who is logged in, which shops they
// see, how customers can pay, and the menu.
/**
 * Retrieve all payment methods stored in Dexie.
 */
export const getPaymentMethodsLocal = async () => {
    return await db.payment_methods.toArray();
};

/**
 * Dumps the entire owner's portfolio into Dexie.
 * Call this after a successful login or explicit manual sync.
 */
export const syncPortfolioToDexie = async (shops) => {
    await db.transaction("rw", db.shops, async () => {
        for (const shop of shops) {
            await db.shops.put(shop); // .put() handles the "upsert" automatically
        }
    });
};

/**
 * Ensures a user exists in the local Dexie store.
 */
export const syncUserToDexie = async (user) => {
    const existing = await db.users.get(user.id);
    if (!existing) {
        await db.users.add({
            id: user.id,
            name: user.name,
            role: user.role,
        });
        console.log(`✅ User ${user.name} synced to Dexie.`);
    }
};

/**
 * Clears the user cache during shift end (Cashup).
 */
export const clearUsersLocal = async () => {
    await db.users.clear();
    console.log("✅ User cache cleared after shift completion.");
};

/**
 * Save the menu (categories, products, shot sizes) the till sells from.
 *
 * Also reconciles the flat `categories` table against the menu, because the
 * menu is the authoritative list of which categories currently exist. This
 * is what stops deleted categories from lingering in ProductForm /
 * RecipesManager after a POS Sync.
 */
export const saveCatalogLocal = async (shopId, data) => {
    const result = await db.catalogs.put({
        shop_id: shopId,
        ...data,
        synced_at: data.synced_at || new Date().toISOString(),
    });

    if (Array.isArray(data.menu)) {
        await reconcileCategoriesAndUnits(data.menu, null, shopId);
    }

    return result;
};

/**
 * Read the saved menu for a shop, or undefined if none is saved yet.
 */
export const getCatalogLocal = async (shopId) => {
    return await db.catalogs.get(shopId);
};

// ==========================================================================
// 2. ORDERS AND TABLES: saving sales
// ==========================================================================
//
// Everything is written here first and uploaded later (section 4), so the till
// never waits for the network. Orders are paid when saved. Tables (tabs) stay
// open while items are added.
/**
 * ORDER & TABLE HELPERS
 */
export const saveOrderLocal = async (orderData) => {
    return await db.orders.put({
        ...orderData,
        synced_at: orderData.synced_at || null,
        created_at: orderData.created_at || new Date().toISOString(),
    });
};

/**
 * The next order number for this shift: 1, 2, 3 ... It carries on from orders
 * that arrived from other devices, so numbers stay in step across the shop.
 * Two devices that are cut off from each other can pick the same number, which
 * is why the kitchen ticket also shows who rang the order and when.
 */
export const nextOrderNo = async (shiftId) => {
    if (!shiftId) return 1;
    const orders = await db.orders.where("shift_id").equals(shiftId).toArray();
    const highest = orders.reduce((max, o) => Math.max(max, parseInt(o.order_no, 10) || 0), 0);
    return Math.max(highest, orders.length) + 1;
};

/**
 * Save a table (tab). Tables upload when they are closed or deferred, not while open.
 */
export const saveTableLocal = async (tableData) => {
    return await db.open_tables.put({
        ...tableData,
        synced_at: tableData.synced_at || null,
        created_at: tableData.created_at || new Date().toISOString(),
    });
};

/**
 * Saves a single order item to Dexie.
 * Because it is being saved locally, it is immediately considered 'placed' (immutable).
 */
export const saveOrderItemLocal = async (itemData) => {
    // Ensure we have a valid ID, generate one if missing (highly recommended)
    const itemId = itemData.id || crypto.randomUUID();

    return await db.order_items.put({
        ...itemData, // Spread incoming data
        id: itemId, // Enforce ID
        placed: 1, // <--- CRITICAL: Every item saved locally is immediately immutable
        synced_at: null, // Ensure not marked as synced yet
        // Ensure metadata is always an object, fallback to empty object or default
        metadata:
            itemData.metadata && typeof itemData.metadata === "object"
                ? itemData.metadata
                : {},
    });
};

/**
 * Closes the table and records the payment method used.
 * @param {string} tableId - The ID of the table to close.
 * @param {string} paymentMethod - The method selected (e.g., 'cash', 'card').
 */
export const closeTableLocal = async (tableId, paymentMethod) => {
    await db.open_tables.update(tableId, {
        status: "closed",
        payment_method: paymentMethod, // Store the method
        synced_at: null, // Reset sync to ensure the server updates the status/payment
    });
};

/**
 * STOCK COUNT HELPERS
 */

// ==========================================================================
// 3. TABLE ITEMS: adding and moving
// ==========================================================================
//
// Items on a table are only ever added or moved, never deleted, so that devices
// in the shop can share a table without losing each other's items.
const round2 = (n) => Math.round(n * 100) / 100;
const round3 = (n) => Math.round(n * 1000) / 1000;

//
// Appends the newly rung items to an open table and recomputes its total from
// everything on the table. Items already on the table are immutable
// (placed: 1) and are never removed here. This used to delete every item on
// the table and re-add only the new ones, which silently dropped earlier
// rounds and reset the total to just the latest round. Append-only is also
// what lets devices replicate a table without losing each other's items.
export const updateTableItemsLocal = async (tableId, newItems) => {
    return db.transaction("rw", db.order_items, db.open_tables, async () => {
        for (const item of newItems) {
            await saveOrderItemLocal({
                id: crypto.randomUUID(),
                orderable_id: tableId,
                product_id: item.product_id,
                name: item.name,
                quantity: item.quantity,
                unit_price: item.unit_price,
                subtotal: item.subtotal,
                metadata: item.metadata || { type: "unit" },
                is_kitchen: !!item.is_kitchen,
                is_bar: !!item.is_bar,
                synced_at: null,
            });
        }

        return recomputeTableTotal(tableId);
    });
};

/**
 * Recompute an open table's total from the lines on it, and save it.
 * Returns the new total.
 */
export const recomputeTableTotal = async (tableId, database = db) => {
    const lines = await database.order_items
        .where("orderable_id")
        .equals(tableId)
        .toArray();
    const total = round2(
        lines.reduce((sum, i) => sum + (parseFloat(i.subtotal) || 0), 0),
    );
    await database.open_tables.update(tableId, { total_amount: total });
    return total;
};

/**
 * Move items from one open table to another. Managers use this when something
 * was rung up on the wrong table, or too much of it was.
 *
 * `moves` is a list of { itemId, quantity }. Moving the whole line moves it as
 * it is. Moving part of a line splits it: the rest stays on the first table and
 * the part moved becomes a new line on the second. Both totals are recomputed.
 *
 * Both tables must still be open. A deferred or closed table has already been
 * uploaded to the server, so changing its items here would not match it.
 *
 * Returns { moved: [{ name, quantity }], from: { id, name, total }, to: { id, name, total } }.
 * Nothing is changed if any part of the request is not valid.
 */
export const moveTableItems = async (
    fromTableId,
    toTableId,
    moves,
    { movedBy = null, database = db } = {},
) => {
    if (!fromTableId || !toTableId) {
        throw new Error("Choose the table to move the items to.");
    }
    if (fromTableId === toTableId) {
        throw new Error("Choose a different table.");
    }
    const requested = (moves || []).filter((m) => m && Number(m.quantity) > 0);
    if (requested.length === 0) {
        throw new Error("Choose at least one item to move.");
    }

    return database.transaction(
        "rw",
        database.order_items,
        database.open_tables,
        async () => {
            const [from, to] = await Promise.all([
                database.open_tables.get(fromTableId),
                database.open_tables.get(toTableId),
            ]);
            if (!from || !to) throw new Error("That table could not be found.");
            if (from.shop_id !== to.shop_id) {
                throw new Error("Items can only be moved within the same shop.");
            }
            if (from.status !== "open" || to.status !== "open") {
                throw new Error(
                    "Items can only be moved between tables that are still open.",
                );
            }

            const now = new Date().toISOString();
            const moved = [];

            for (const { itemId, quantity } of requested) {
                const line = await database.order_items.get(itemId);
                if (!line || line.orderable_id !== fromTableId) {
                    throw new Error(
                        "An item is no longer on this table. Close this window and try again.",
                    );
                }
                const qty = Number(quantity);
                const have = Number(line.quantity);
                if (qty > have + 1e-9) {
                    throw new Error(
                        `There are only ${have} of "${line.name}" on this table.`,
                    );
                }

                const trail = { moved_from: fromTableId, moved_at: now, moved_by: movedBy };
                if (Math.abs(qty - have) < 1e-9) {
                    // the whole line goes
                    await database.order_items.update(line.id, {
                        orderable_id: toTableId,
                        ...trail,
                    });
                } else {
                    // part of the line goes: split it
                    const unit = parseFloat(line.unit_price) || 0;
                    const left = round3(have - qty);
                    await database.order_items.update(line.id, {
                        quantity: left,
                        subtotal: round2(unit * left),
                    });
                    const { id: _unused, ...rest } = line;
                    await database.order_items.put({
                        ...rest,
                        id: crypto.randomUUID(),
                        orderable_id: toTableId,
                        quantity: qty,
                        subtotal: round2(unit * qty),
                        synced_at: null,
                        ...trail,
                    });
                }
                moved.push({ name: line.name, quantity: qty });
            }

            const fromTotal = await recomputeTableTotal(fromTableId, database);
            const toTotal = await recomputeTableTotal(toTableId, database);
            return {
                moved,
                from: { id: fromTableId, name: from.name, total: fromTotal },
                to: { id: toTableId, name: to.name, total: toTotal },
            };
        },
    );
};

// ==========================================================================
// 4. UPLOADING SALES: orders and tables
// ==========================================================================
//
// This is the sync the till runs, by hand (Sync button) and in the background
// (every 30 minutes). Open tables are never uploaded.
/**
 * Helper to safely get CSRF Token
 */
export const getCsrfToken = () => {
    const meta = document.querySelector('meta[name="csrf-token"]');
    return meta ? meta.content : "";
};

/**
 * Which records the server upload picks up. The upload and countUnsynced both
 * use these, so "what is waiting" always matches "what will be sent".
 *  - orders: not uploaded yet, from this shop, rung by a user known on this device
 *  - tables: not uploaded yet, from this shop, and no longer open. A table that is
 *    still being entered is not uploaded until it is closed or deferred.
 */
const isUnsyncedOrder = (shopId, userIds) => (o) =>
    o.synced_at == null && o.shop_id === shopId && userIds.has(o.user_id);

const isUnsyncedTable = (shopId) => (t) =>
    t.synced_at == null && t.shop_id === shopId && t.status !== "open";

/**
 * Just-in-Time Reconciliation
 * Call this at the start of syncOrdersToServer and syncTablesToServer
 */
const getAndEnsureShiftConsistency = async () => {
    const activeShiftId = localStorage.getItem("terminal_shift_id");

    if (!activeShiftId) return; // Or handle the case where no shift is active

    // Reconcile Orders
    const staleOrders = await db.orders
        .filter((o) => !o.synced_at && o.shift_id !== activeShiftId)
        .toArray();

    for (const order of staleOrders) {
        await db.orders.update(order.id, { shift_id: activeShiftId });
    }

    // Reconcile Tables
    const staleTables = await db.open_tables
        .filter((t) => !t.synced_at && t.shift_id !== activeShiftId)
        .toArray();

    for (const table of staleTables) {
        await db.open_tables.update(table.id, { shift_id: activeShiftId });
    }
};

/**
 * REUSABLE HELPER: Attaches items to records
 */
const attachItemsToRecords = async (records) => {
    console.log(
        "🛠 [Sync Helper] Attaching items to",
        records.length,
        "records...",
    );

    try {
        const result = await Promise.all(
            records.map(async (record) => {
                try {
                    // This is the line that likely throws "Invalid key"
                    const items = await db.order_items
                        .where("orderable_id")
                        .equals(record.id)
                        .toArray();

                    return {
                        ...record,
                        items: items || [],
                    };
                } catch (innerErr) {
                    console.error(
                        "❌ [Sync Helper] Error mapping record ID:",
                        record.id,
                        innerErr,
                    );
                    throw innerErr; // Re-throw to be caught by the outer catch
                }
            }),
        );
        console.log("✅ [Sync Helper] Items attached successfully.");
        return result;
    } catch (err) {
        console.error("❌ [Sync Helper] CRITICAL FAILURE:", err);
        throw err; // Stop execution
    }
};

export const syncOrdersToServer = async () => {
    await getAndEnsureShiftConsistency();

    // 1. Get current context
    const currentShopId = localStorage.getItem("terminal_shop_id");
    const localUsers = await db.users.toArray();
    const localUserIds = new Set(localUsers.map((u) => u.id));

    // 2. Filter orders by shop_id and ensure user exists locally
    const unsyncedOrders = await db.orders
        .filter(isUnsyncedOrder(currentShopId, localUserIds))
        .toArray();

    if (unsyncedOrders.length === 0) return;

    const response = await fetch("/sales/sync-orders", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Device-Id": localStorage.getItem("terminal_device_id") || "",
            "X-CSRF-TOKEN": getCsrfToken(),
        },
        body: JSON.stringify({
            orders: await attachItemsToRecords(unsyncedOrders),
        }),
    });

    if (!response.ok) {
        throw new Error(await handleSyncError(response));
    }

    const now = new Date().toISOString();
    for (const order of unsyncedOrders) {
        await db.orders.update(order.id, { synced_at: now });
        await db.order_items
            .where("orderable_id")
            .equals(order.id)
            .modify({ synced_at: now });
    }
};

export const syncTablesToServer = async () => {
    await getAndEnsureShiftConsistency();

    // 1. Get current shop context
    const currentShopId = localStorage.getItem("terminal_shop_id");

    // 2. Filter tables by shop_id, synced status, AND ensure status is NOT 'open'
    const tablesToSync = await db.open_tables
        .filter(isUnsyncedTable(currentShopId))
        .toArray();

    if (tablesToSync.length === 0) return;

    const response = await fetch("/sales/sync-tables", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Device-Id": localStorage.getItem("terminal_device_id") || "",
            "X-CSRF-TOKEN": getCsrfToken(),
        },
        body: JSON.stringify({
            tables: await attachItemsToRecords(tablesToSync),
        }),
    });

    if (!response.ok) throw new Error(await handleSyncError(response));

    const now = new Date().toISOString();
    for (const table of tablesToSync) {
        await db.open_tables.update(table.id, { synced_at: now });
        await db.order_items
            .where("orderable_id")
            .equals(table.id)
            .modify({ synced_at: now });
    }
};

/**
 * How many finished records are waiting to be uploaded to the server.
 * Returns { orders, tables, total }. Uses the same rules as the upload itself.
 */
export const countUnsynced = async () => {
    const shopId = localStorage.getItem("terminal_shop_id");
    if (!shopId) return { orders: 0, tables: 0, total: 0 };

    const userIds = new Set((await db.users.toArray()).map((u) => u.id));
    const orders = await db.orders.filter(isUnsyncedOrder(shopId, userIds)).count();
    const tables = await db.open_tables.filter(isUnsyncedTable(shopId)).count();
    return { orders, tables, total: orders + tables };
};

// ==========================================================================
// 5. INVENTORY AND STOCK
// ==========================================================================
//
// Downloading the catalog, and counting or adding stock. These are uploaded
// only when staff choose to, so they are not part of the background sync.
/**
 * Fetch categories & units from server and save locally
 */
export const syncInventoryLocal = async () => {
    try {
        // 1. Fetch from backend
        const response = await fetch("/inventory/sync", {
            method: "GET",
            headers: {
                "Content-Type": "application/json",
                "X-Device-Id": localStorage.getItem("terminal_device_id") || "",
                "X-CSRF-TOKEN":
                    document.querySelector('meta[name="csrf-token"]')
                        ?.content || "",
            },
        });

        if (!response.ok) {
            throw new Error(`Server returned ${response.status}`);
        }

        const data = await response.json();
        const shopId = localStorage.getItem("terminal_shop_id");

        // 2 & 3. Reconcile categories and units — authoritative replace.
        // Deleted categories / units disappear from every local selector
        // instead of lingering forever.
        await reconcileCategoriesAndUnits(
            data.categories,
            data.units,
            shopId,
        );
        if (data.categories?.length > 0) {
            console.log(
                `✅ Reconciled ${data.categories.length} categories locally`,
            );
        }
        if (data.units?.length > 0) {
            console.log(
                `✅ Reconciled ${data.units.length} units locally`,
            );
        }

        // 4. Save payment methods (unchanged — additive is fine; these are
        // not selectable from ProductForm / RecipesManager).
        if (data.payment_methods?.length > 0) {
            await db.payment_methods.bulkPut(
                data.payment_methods.map((p) => ({
                    id: p.id,
                    name: p.name,
                    slug: p.slug,
                })),
            );
            console.log(
                `✅ Saved ${data.payment_methods.length} payment methods locally`,
            );
        }

        return {
            categories: data.categories,
            units: data.units,
            payment_methods: data.payment_methods,
        };
    } catch (err) {
        console.error("❌ Inventory sync failed:", err);
        throw err;
    }
};

/**
 * Saves or updates a count in the local ledger.
 * Since product_id is the PK, this is idempotent.
 */
export const saveStockCountLocal = async (productId, totalBaseUnits) => {
    return await db.stock_counts.put({
        product_id: productId,
        quantity_total_base_units: totalBaseUnits,
        created_at: new Date().toISOString(),
    });
};

/**
 * Removes a specific count from the local ledger.
 */
export const deleteStockCountLocal = async (productId) => {
    return await db.stock_counts.delete(productId);
};

/**
 * Retrieves all pending stock counts.
 */
const getAllStockCountsLocal = async () => {
    return await db.stock_counts.toArray();
};

/**
 * Upload the saved stock counts.
 */
export const syncStockCountsToServer = async () => {
    const counts = await getAllStockCountsLocal();
    if (counts.length === 0) {
        console.log("ℹ️ No pending stock counts to sync.");
        return;
    }

    console.log(`🔄 Syncing ${counts.length} stock counts...`);

    try {
        const response = await fetch(route("stock.count.reconcile"), {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-Device-Id": localStorage.getItem("terminal_device_id") || "",
                "X-CSRF-TOKEN": getCsrfToken(),
            },
            // Payload structure matches backend validation
            body: JSON.stringify({ counts: counts }),
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            console.error(
                "❌ Server rejected count sync:",
                response.status,
                errorData,
            );
            throw new Error(`Server returned ${response.status}`);
        }

        // IMPORTANT: The controller returns JSON confirming items processed.
        // Based on your approval, the controller returns { message: '...', processed_items: N }
        const result = await response.json();

        // Verify safety: Only wipe if the server acknowledges receipt.
        // Because the backend logic is idempotent (it matches existing values),
        // it is safe to wipe the local table after the POST returns 200.
        await db.stock_counts.clear();
        console.log(
            `✅ Stock count sync complete. Wiped local ledger. Server processed: ${result.processed_items}`,
        );

        return result;
    } catch (err) {
        console.error("❌ Stock count sync failed:", err);
        throw err; // Propagate error to UI
    }
};

// --- HELPER FUNCTIONS FOR ADD STOCK WORKFLOW ---
/**
 * Adds or updates a stock entry in the temporary local table.
 * Since product_id is the Primary Key, calling put() performs an upsert:
 * - If product_id exists, it overwrites the record.
 * - If product_id does not exist, it creates a new record.
 *
 * @param {object} product - The product object (must contain .id)
 * @param {number|string} quantityToAdd - The amount to add
 */
export async function addStockLocally(product, quantityToAdd) {
    const pid = product.id;
    const qtyFloat = parseFloat(quantityToAdd);

    if (!pid) throw new Error("Product ID missing.");
    if (isNaN(qtyFloat) || qtyFloat <= 0) throw new Error("Invalid quantity.");

    return db.temp_stock_adds
        .put({
            product_id: pid,
            added_quantity: qtyFloat,
        })
        .then(() => {
            console.log(
                `Queued stock add locally for P:${pid}, Qty:${qtyFloat}`,
            );
        });
}

/**
 * Retrieves all pending stock adds formatted for the backend bulk API.
 */
async function getPendingStockAddsLocal() {
    return await db.temp_stock_adds.toArray();
}

/**
 * Deletes a specific pending addition from the temporary table.
 *
 * @param {string} productId - The UUID of the product to remove.
 */
export async function deleteStockAddLocal(productId) {
    return db.temp_stock_adds.delete(productId).then(() => {
        console.log(`Deleted local stock add queue for P:${productId}`);
    });
}

/**
 * Syncs pending local stock additions to the Laravel backend.
 * This function is called by the Parent Component.
 */
export async function syncStockAddsToServer(shopId) {
    if (!shopId) throw new Error("No active shop ID available for sync.");

    const pending = await getPendingStockAddsLocal();

    if (pending.length === 0) {
        return { synced_count: 0 };
    }

    console.log(`🔄 Syncing ${pending.length} global pending stock adds...`);

    const payload = {
        updates: pending.map((item) => ({
            product_id: item.product_id,
            added_quantity: item.added_quantity,
        })),
    };

    try {
        const response = await window.axios.put(
            route("stock.add-stock"),
            payload,
        );

        if (response.status === 200 || response.status === 207) {
            await db.temp_stock_adds.clear();
            console.log("✅ Stock add sync successful and temp DB cleared.");
        }
        return response.data;
    } catch (err) {
        // Here we extract the specific message sent from the Controller
        if (err.response && err.response.data && err.response.data.error) {
            console.error(
                "❌ Stock add sync failed (Server Error):",
                err.response.data.error,
            );
        } else {
            console.error(
                "❌ Stock add sync failed (Network/Other):",
                err.message,
            );
        }

        // Re-throw if you need the calling component to handle it too
        throw err;
    }
}
