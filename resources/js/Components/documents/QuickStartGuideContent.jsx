// Quick Start guide (A4, three to four pages). Printed from the welcome page.
// Describes what the app does today. Keep it in step with the features.

const INK = "#241C15";
const GREEN = "#123D26";
const RED = "#D8392A";
const MUTED = "#5C5346";
const LINE = "#E8DFCB";
const CREAM = "#FFFCF5";
const BLUE = "#2B6CA3";

const page = {
    pageBreakAfter: "always",
    padding: "16mm 14mm",
    fontFamily: 'Georgia, "Times New Roman", serif',
    color: INK,
    fontSize: "11pt",
    lineHeight: 1.55,
    backgroundColor: "#fff",
};
const header = {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-end",
    borderBottom: `2pt solid ${GREEN}`,
    paddingBottom: "8pt",
    marginBottom: "18pt",
};
const brand = { fontSize: "13pt", fontWeight: 700, color: GREEN, letterSpacing: "0.5pt" };
const pageLabel = { fontSize: "8pt", color: MUTED, letterSpacing: "1pt" };
const h1 = { fontSize: "20pt", fontWeight: 700, color: GREEN, margin: "0 0 4pt" };
const h1sub = { fontSize: "10pt", color: MUTED, margin: "0 0 16pt" };
const h2 = { fontSize: "13pt", fontWeight: 700, color: RED, margin: "14pt 0 6pt" };
const p = { margin: "0 0 8pt" };
const divider = { borderBottom: `0.5pt solid ${LINE}`, margin: "12pt 0" };
const stepRow = { display: "flex", gap: "10pt", marginBottom: "8pt" };
const stepNum = {
    flexShrink: 0,
    width: "18pt",
    height: "18pt",
    borderRadius: "9pt",
    backgroundColor: GREEN,
    color: CREAM,
    fontSize: "9pt",
    fontWeight: 700,
    textAlign: "center",
    lineHeight: "18pt",
};
const stepTitle = { fontWeight: 700, marginBottom: "2pt" };
const roleTitle = { fontWeight: 700, color: GREEN, marginBottom: "2pt" };
const tableWrap = { border: `0.5pt solid ${LINE}`, margin: "6pt 0 4pt" };
const tableRow = {
    display: "flex",
    justifyContent: "space-between",
    padding: "5pt 8pt",
    borderBottom: `0.5pt solid ${LINE}`,
    fontFamily: "Courier, monospace",
    fontSize: "10pt",
};
const tableValue = { fontWeight: 700, color: BLUE };

function Footer({ label }) {
    return (
        <div
            style={{
                fontSize: "8pt",
                color: MUTED,
                borderTop: `0.5pt solid ${LINE}`,
                paddingTop: "6pt",
                marginTop: "18pt",
            }}
        >
            {label}
        </div>
    );
}

const TOTAL = 4;
const label = (n) => `Mom & Pop POS | Quick Start Guide | Page ${n} of ${TOTAL}`;

const setupSteps = [
    ["1", "Create your account", "Sign up with your email. This gives you an Owner account. Treat it as your master key, not your everyday login."],
    ["2", "Add your shop", "Name the business and choose its type: Normal Shop, Bar or Restobar. Bar and Restobar also set the standard shot size every bottle in that shop uses."],
    ["3", "Create a shop manager account", "This is the account that runs the floor day to day. Give it to whoever manages the business on the ground, which may still be you."],
    ["4", "Log out, then log back in as the shop manager", "Your Owner account stays for setup and for managing more than one shop. Day-to-day work happens on the shop manager account."],
    ["5", "Pair each device", "The first login on a device needs the full password. After that the device unlocks with a 4-digit PIN. To unpair a device, use Reset Terminal on the login screen."],
];

const roles = [
    ["Owner", "Sets up the business and its shops. Can manage more than one shop. Used for setup, not for ringing up sales."],
    ["Shop Manager", "Runs the shop day to day. Creates managers and staff, manages products and stock, runs cash-up, and can turn on automatic receipts."],
    ["Manager", "Manages products and stock, moves items between open tables, creates staff, and can switch between working on the floor and in the bar."],
    ["Cashier", "Rings up sales, opens and pays tables, and does stock counts."],
    ["Bartender", "Rings up and serves drinks from the bar. Bar slips are not printed for their own sales."],
    ["Waiter", "Takes orders for tables and the floor. Bar items they ring up print a slip at the bar."],
    ["Staff", "Clocks attendance in and out on the attendance terminal."],
];

const stockTable = [
    ["Empty bottle weight", "500g"],
    ["Full bottle weight", "1250g"],
    ["Capacity", "750ml"],
    ["Shop shot size", "25ml"],
    ["Shots per full bottle", "30"],
];

export default function QuickStartGuideContent() {
    return (
        <div>
            <style>{"@page { size: A4; margin: 0; }"}</style>

            {/* Page 1: set up */}
            <div style={page}>
                <div style={header}>
                    <span style={brand}>MOM &amp; POP POS</span>
                    <span style={pageLabel}>QUICK START GUIDE</span>
                </div>
                <h1 style={h1}>From sign-up to your first sale</h1>
                <p style={h1sub}>
                    Five steps. Do them once, and every device after that is a
                    4-digit PIN away.
                </p>
                {setupSteps.map(([n, t, d]) => (
                    <div style={stepRow} key={n}>
                        <span style={stepNum}>{n}</span>
                        <div>
                            <p style={stepTitle}>{t}</p>
                            <p style={{ margin: 0 }}>{d}</p>
                        </div>
                    </div>
                ))}
                <div style={divider} />
                <h2 style={h2}>Who can do what</h2>
                {roles.map(([title, desc]) => (
                    <div key={title} style={{ marginBottom: "8pt" }}>
                        <p style={roleTitle}>{title}</p>
                        <p style={{ margin: 0 }}>{desc}</p>
                    </div>
                ))}
                <Footer label={label(1)} />
            </div>

            {/* Page 2: shop type, stock, units */}
            <div style={page}>
                <div style={header}>
                    <span style={brand}>MOM &amp; POP POS</span>
                    <span style={pageLabel}>QUICK START GUIDE</span>
                </div>
                <h1 style={h1}>Shop type, stock and units</h1>
                <p style={h1sub}>Set this up once, for how you actually sell.</p>

                <h2 style={h2}>Shop type</h2>
                <p style={p}>
                    A Normal Shop keeps everything in plain units, with no bottle or
                    alcohol setup. Bar and Restobar unlock bottle stock, and that is
                    where you set the shop's standard shot size.
                </p>

                <h2 style={h2}>Bottles, by weight</h2>
                <p style={p}>
                    For Bar and Restobar shops, enter a bottle's empty weight, full
                    weight and capacity when you create the product. With the
                    shop's shot size, the system works out how many shots are left,
                    even mid-pour, from what the bottle weighs.
                </p>
                <div style={tableWrap}>
                    {stockTable.map(([l, v], i) => (
                        <div
                            key={l}
                            style={{
                                ...tableRow,
                                borderBottom: i === stockTable.length - 1 ? "none" : tableRow.borderBottom,
                            }}
                        >
                            <span>{l}</span>
                            <span style={tableValue}>{v}</span>
                        </div>
                    ))}
                </div>
                <p style={{ ...p, fontSize: "9.5pt", color: MUTED }}>
                    The figures above are an example.
                </p>

                <h2 style={h2}>Things sold one at a time</h2>
                <p style={p}>
                    A soda or a plate of food is stock counted one unit at a time.
                    This applies to every shop type.
                </p>

                <h2 style={h2}>Packs and bulk buys</h2>
                <p style={p}>
                    Some products come packed, such as a six-pack. When the pack is
                    sold, the system opens it and tracks the units inside from then
                    on. If you buy in bulk, for example a case of 24, set that up
                    once when you create the product so stock counts match how you
                    buy.
                </p>
                <p style={p}>
                    Add Stock is for quick top-ups during the day. Adding "1" six-pack
                    logs the 6 units inside. Creating or editing a product is where
                    the packaging is defined. Both are for Manager and Shop Manager
                    accounts.
                </p>
                <Footer label={label(2)} />
            </div>

            {/* Page 3: devices and printing */}
            <div style={page}>
                <div style={header}>
                    <span style={brand}>MOM &amp; POP POS</span>
                    <span style={pageLabel}>QUICK START GUIDE</span>
                </div>
                <h1 style={h1}>Devices, kitchen and bar</h1>
                <p style={h1sub}>
                    Phones and tablets your shop already owns can share the same
                    live tables, and print to the right place.
                </p>

                <h2 style={h2}>Name each device</h2>
                <p style={p}>
                    On any device, tap the device button at the bottom left of the
                    screen. Give the device a name, such as Bar, Kitchen
                    or Manager phone. Devices on the same shop Wi-Fi link up on their
                    own, and each one sees the same open tables.
                </p>

                <h2 style={h2}>Set the printers</h2>
                <p style={p}>
                    On the device with the bar or counter printer, tick "A printer is
                    connected to this device". Bills and receipts print where they are
                    rung up, or on the device chosen under "Print bills on".
                </p>
                <p style={p}>
                    On the device with the kitchen printer, tick "This is the kitchen
                    device". Items from kitchen categories then print there as soon as
                    they are placed or added to a table, with the staff name and the
                    table or order number.
                </p>
                <p style={p}>
                    On the device with the bar printer, tick "This is the bar device".
                    When a waiter rings up bar items, a slip prints there, so the bar
                    only hands out what is on a slip. Bartenders' own sales do not
                    print one. A manager working in the bar can switch to "In the bar"
                    so their own orders do not print one either.
                </p>

                <h2 style={h2}>Choose the kitchen and bar categories</h2>
                <p style={p}>
                    In Stock, open the category manager. Tick Kitchen or Bar on each
                    category, or tap the buttons beside an existing one. A category can
                    be both, or neither.
                </p>

                <h2 style={h2}>Receipts</h2>
                <p style={p}>
                    By default, a receipt prints when someone taps Print. A Shop
                    Manager, a Manager or the owner can turn on automatic receipts in
                    the shop settings. Then the customer's receipt prints by itself
                    when an order or table is paid. Use it for counter service where
                    every customer takes a slip. Leave it off where a bill is only
                    printed on request, to save paper.
                </p>
                <p style={p}>
                    Every slip has the shop's name at the top and Mom &amp; Pop POS at
                    the bottom.
                </p>
                <Footer label={label(3)} />
            </div>

            {/* Page 4: day to day and cash-up */}
            <div style={page}>
                <div style={header}>
                    <span style={brand}>MOM &amp; POP POS</span>
                    <span style={pageLabel}>QUICK START GUIDE</span>
                </div>
                <h1 style={h1}>Day to day, and closing out</h1>
                <p style={h1sub}>What happens between opening the till and cash-up.</p>

                <h2 style={h2}>Sales and tables</h2>
                <p style={p}>
                    Use Fast Sale for a quick counter transaction. Use a table for
                    guests who are staying a while. A table stays open until it is
                    closed or deferred, and open tables are not uploaded.
                </p>
                <p style={p}>
                    Managers can move items between open tables, whole lines or part
                    of a line, when something was rung up on the wrong table or too
                    much of it was. They can also transfer a table to another member
                    of staff, and defer a table for a walk-out so it is recorded
                    rather than left open.
                </p>

                <h2 style={h2}>Quantity and speed on the till</h2>
                <p style={p}>
                    One tap adds one of a product. The Qty button sets how many the
                    next product adds, and goes back to one after that product. On a
                    phone the ticket is a bar at the bottom that opens when tapped.
                    On tablets and larger screens, the ticket sits beside the
                    products.
                </p>

                <h2 style={h2}>Syncing</h2>
                <p style={p}>
                    Each device uploads its finished sales to the server by itself
                    every 30 minutes, when it is online and something is waiting. The
                    Sync button does the same thing at any time, and staff should still
                    press it before they clock off.
                </p>
                <p style={p}>
                    Cash-up can only total the sales that have reached the server, so
                    every device that made a sale should have synced first.
                </p>

                <h2 style={h2}>Cash-up and reports</h2>
                <p style={p}>
                    Cash-up gives an itemised total for each payment method, each staff
                    member's payout, which you can print, and the day's logged expenses.
                    Wasted stock, voided tables and deferred tables are also on the
                    report. Nothing is silently deleted. It is recorded and visible.
                </p>
                <p style={p}>
                    Every past cash-up is saved and can be reopened or reprinted at any
                    time, which is useful for settling a dispute weeks later.
                </p>

                <div style={divider} />
                <p style={{ ...p, fontSize: "10pt" }}>
                    Questions? Reach us on WhatsApp or by phone at +263 77 327 0659,
                    or by email.
                </p>
                <Footer label={label(4)} />
            </div>
        </div>
    );
}
