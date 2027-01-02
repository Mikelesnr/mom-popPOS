import { tableStaff } from "@/Utils/staff";

it("offers only this shop's floor staff", () => {
    const users = [
        { id: 1, role: "waiter", shop_id: "a" },
        { id: 2, role: "admin", shop_id: null },
        { id: 3, role: "cashier", shop_id: "b" },
        { id: 4, role: "shop_manager", shop_id: "a" },
    ];
    expect(tableStaff(users, "a").map((u) => u.id)).toEqual([1, 4]);
});
