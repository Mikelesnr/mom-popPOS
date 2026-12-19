import { Head } from "@inertiajs/react";
import DeviceSyncProvider from "@/Components/Devices/DeviceSyncProvider";

/**
 * Layout for the till screens (shop manager, manager, cashier, bartender,
 * waiter). It has no header or navigation of its own: the screen supplies a
 * StaffShell, which keeps the whole display for selling.
 */
export default function StaffLayout({ children }) {
    return (
        <DeviceSyncProvider>
            <Head title="Dashboard" />
            {children}
        </DeviceSyncProvider>
    );
}
