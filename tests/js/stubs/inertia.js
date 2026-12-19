import React from "react";

// Stands in for @inertiajs/react in the UI tests.
export const __state = { props: { auth: { user: { id: "u1", name: "Tendai", shop_id: "shop-1", role: "cashier" } } } };
export const usePage = () => ({ props: __state.props });
export const Head = () => null;
export const Link = ({ children, href, ...rest }) => React.createElement("a", { href, ...rest }, children);
export const router = { visit() {}, get() {}, post() {}, reload() {} };
