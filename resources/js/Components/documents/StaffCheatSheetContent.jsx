// Staff quick reference (A5). Printed from the welcome page.

const INK = "#241C15";
const GREEN = "#123D26";
const RED = "#D8392A";
const MUTED = "#5C5346";
const CREAM = "#FFFCF5";

const page = {
    padding: "12mm",
    fontFamily: 'Georgia, "Times New Roman", serif',
    color: INK,
    fontSize: "10.5pt",
    lineHeight: 1.45,
    backgroundColor: "#fff",
};

const header = {
    backgroundColor: GREEN,
    color: CREAM,
    padding: "10pt 12pt",
    marginBottom: "12pt",
};
const brand = { fontSize: "10pt", fontWeight: 700, letterSpacing: "1pt", margin: 0 };
const title = { fontSize: "17pt", fontWeight: 700, margin: "3pt 0 0" };

const sectionTitle = {
    fontSize: "10pt",
    fontWeight: 700,
    color: RED,
    margin: "0 0 4pt",
    textTransform: "uppercase",
    letterSpacing: "0.5pt",
};
const section = { marginBottom: "11pt" };

const bulletRow = { display: "flex", gap: "7pt", marginBottom: "4pt" };
const bulletMark = { color: RED, fontWeight: 700, flexShrink: 0 };

const box = {
    border: `1pt solid ${MUTED}`,
    padding: "8pt",
    marginBottom: "4pt",
    backgroundColor: "#FBF8F1",
};

function Bullet({ children }) {
    return (
        <div style={bulletRow}>
            <span style={bulletMark}>•</span>
            <span>{children}</span>
        </div>
    );
}

export default function StaffCheatSheetContent() {
    return (
        <div style={page}>
            <style>{"@page { size: A5; margin: 0; }"}</style>

            <div style={header}>
                <p style={brand}>MOM &amp; POP POS</p>
                <p style={title}>Staff Quick Reference</p>
            </div>

            <div style={section}>
                <p style={sectionTitle}>Logging in</p>
                <Bullet>
                    Use your 4-digit PIN on a device your shop has already set up.
                </Bullet>
                <Bullet>
                    New device, or forgot your PIN? Ask your manager. To unpair a
                    device, use Reset Terminal on the login screen.
                </Bullet>
            </div>

            <div style={section}>
                <p style={sectionTitle}>Where things are</p>
                <Bullet>
                    <b>Top left:</b> two round buttons. The menu button opens every
                    screen, the Light or Dark setting, and Log out. The Log out
                    button by itself is for handing the device to the next person.
                    If you have unplaced items on the ticket, it asks first.
                </Bullet>
                <Bullet>
                    <b>Phone (narrower than a tablet):</b> the product buttons fill
                    the screen. The category tabs are at the top. At the top right
                    are two floating buttons: <b>Qty</b> (how many the next product
                    adds) and the <b>table icon</b> (View open tables). The ticket is
                    a bar at the bottom showing the number of items and the total.
                    Tap the bar to open the whole ticket, and tap it again to close.
                    It never opens by itself.
                </Bullet>
                <Bullet>
                    <b>Tablet, computer, or a phone turned sideways:</b> the products
                    are on the left and the ticket on the right. The Qty button sits
                    at the right end of the category tabs. The View My Open Tables
                    button is under the ticket.
                </Bullet>
                <Bullet>
                    <b>Sync</b> is at the right end of the category tabs.
                </Bullet>
            </div>

            <div style={section}>
                <p style={sectionTitle}>Buttons on the till</p>
                <Bullet>
                    <b>Product:</b> one tap adds one. Bottles ask for Shot, Double
                    or Bottle first.
                </Bullet>
                <Bullet>
                    <b>Qty:</b> tap it, type the number, confirm. The next product
                    you tap adds that many, then it goes back to one.
                </Bullet>
                <Bullet>
                    <b>Ticket + and −:</b> change how many of a line. <b>Remove</b>
                    takes a line off. Lines marked <b>Sent</b> are already on the
                    table and cannot be changed here.
                </Bullet>
                <Bullet>
                    <b>Print</b> (small link at the top of the ticket): prints the
                    ticket. Shown when there is something on the ticket or a table is
                    open.
                </Bullet>
                <Bullet>
                    <b>Fast Sale:</b> takes payment for the ticket now. Shown when no
                    table is open.
                </Bullet>
                <Bullet>
                    <b>Open Table:</b> asks for a table name or number and keeps the
                    ticket open for that table.
                </Bullet>
                <Bullet>
                    <b>Update Table</b> and <b>Close Table</b>: shown while a table is
                    open. Update adds only the new items to the table. Close takes
                    payment for the whole table.
                </Bullet>
                <Bullet>
                    <b>View My Open Tables:</b> lists your open tables. Tap one to
                    load it onto the ticket. At the top of the list, the End of Shift
                    Action lets you defer a table.
                </Bullet>
                <Bullet>
                    <b>Payment screen:</b> choose the method in the dropdown. For
                    cash, Exact Amount is set for you. Quick Pay rounds up to the next
                    five. $20, $50 and $100 are quick amounts, and Custom Amount opens
                    a keypad. The change is shown. Save Sale records the payment. Cancel
                    goes back without recording anything.
                </Bullet>
            </div>

            <div style={section}>
                <p style={sectionTitle}>Manage Tables (from the menu)</p>
                <Bullet>
                    Shows every open table in the shop, with the staff member who
                    opened it. Tap a table for its actions:
                </Bullet>
                <Bullet>
                    <b>Transfer Table:</b> gives the table to another member of staff.
                </Bullet>
                <Bullet>
                    <b>Move Items:</b> moves items to another open table. Shop managers
                    and managers only.
                </Bullet>
                <Bullet>
                    <b>Defer Table:</b> for a walk-out. The table is kept on record and
                    not paid tonight.
                </Bullet>
                <Bullet>
                    <b>Void Table:</b> for a table that should not be charged. It is
                    recorded on the cash-up, not deleted.
                </Bullet>
            </div>

            <div style={section}>
                <p style={sectionTitle}>Ringing up a sale</p>
                <Bullet>
                    One tap on a product adds one. Bottles ask for the size first.
                </Bullet>
                <Bullet>
                    For several of the same thing, tap Qty, type the number, then
                    tap the product. The next product goes back to one.
                </Bullet>
                <Bullet>
                    Quick counter sale? Use Fast Sale. Guests staying a while? Open
                    a table so it stays open until they pay.
                </Bullet>
            </div>

            <div style={section}>
                <p style={sectionTitle}>Kitchen and bar</p>
                <Bullet>
                    Kitchen items print in the kitchen as soon as you place them, or
                    add them to a table.
                </Bullet>
                <Bullet>
                    When you ring up bar items, a slip prints at the bar. The bar
                    only hands out what is on a slip. Bartenders do not need a slip
                    for their own sales.
                </Bullet>
            </div>

            <div style={section}>
                <p style={sectionTitle}>Receipts</p>
                <Bullet>
                    Your manager may have turned on automatic receipts. If so, the
                    customer's receipt prints when you take payment. If not, tap
                    Print on the ticket.
                </Bullet>
            </div>

            <div style={section}>
                <p style={sectionTitle}>Syncing your sales</p>
                <div style={box}>
                    <p style={{ fontWeight: 700, margin: "0 0 3pt" }}>
                        Your sales upload by themselves every 30 minutes when the
                        device is online.
                    </p>
                    <p style={{ margin: 0 }}>
                        Still press Sync before you clock off. Cash-up cannot total
                        your sales until they have reached the server. Open tables
                        are not uploaded until they are closed or deferred.
                    </p>
                </div>
            </div>

            <div style={section}>
                <p style={sectionTitle}>Good to know</p>
                <Bullet>
                    A table that will not be paid tonight: ask a manager to defer
                    it, rather than leaving it open.
                </Bullet>
                <Bullet>
                    Wrong table, or too much rung up? Ask a manager to move the
                    items. They can move part of a line or the whole line.
                </Bullet>
                <Bullet>
                    Breakages and spills are logged as waste by a manager. Tell
                    them, so the stock still shows on the books.
                </Bullet>
            </div>
        </div>
    );
}
