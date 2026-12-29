# Shop administration: devices, removal, tax, exports

Owners, shop managers and managers (the `management` gate, for their own shop) can:

- **See every device** paired with the shop, online or not, with the last time it synced.
  `GET /shops/{shop}/devices`. Shown in the Shop devices panel on the till.
- **Remove a device.** `POST /shops/{shop}/devices/{device}/wipe`. The device is
  blacklisted in `shop_devices`. From then on:
  - its polls are refused with `403 device_blacklisted`, and the device clears its
    shop data and stops (`removeFromShop` in `engine.js`);
  - its sales uploads are refused by `RefuseBlacklistedDevice`, which reads the
    `X-Device-Id` header that the till now sends with every sync request.
- **Set a tax rate.** `PATCH /shops/{shop}/tax` with `tax_rate` (0 to 100, or null for
  no tax). Prices are taken to include the tax. Slips show `Includes tax N%: $x`
  when a rate is set, and show nothing extra when it is not.
- **Download records.** `GET /shops/{shop}/exports/sales.csv?from=&to=` (sales and
  tables, default last 30 days) and `GET /shops/{shop}/exports/stock.csv`. Owners see
  these on the owner dashboard.

Only the owner, shop managers and managers can reset a staff member's PIN, and nobody
can reset their own. Management can also send a password reset by email.

**Known limit.** A device's identity is its stored device id. If someone clears all
browser data, the device gets a new id and is not blacklisted. The next step is for
new devices to need a manager's approval before they can pair.

**Warnings.** A kitchen or bar device the shop has used that is now off shows a banner
to managers across the top of the till.
