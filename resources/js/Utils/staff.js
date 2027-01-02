const TABLE_ROLES = ["manager", "shop_manager", "cashier", "bartender", "waiter"];

/**
 * Who a table can be given to: floor staff of that shop. The local user cache
 * also holds anyone who has opened the dashboard here, such as system admins.
 * Entries cached before shop_id was saved are matched on role alone.
 */
export function tableStaff(users, shopId) {
    return (users || []).filter(
        (u) => TABLE_ROLES.includes(u.role) && (!u.shop_id || u.shop_id === shopId),
    );
}
