# Staff shell and theme

The till screens (shop manager, manager, cashier, bartender, waiter) no longer have
a header or a drop-down navigation. They sit inside `StaffShell`, which gives the
whole display to selling.

## What staff see

- **Floating buttons**, top left: a menu button and a log out button. Log out is
  one tap away without opening the menu, for quick changes between staff.
- **Navigation**: the menu opens a full-screen view with a button for each screen
  the role can use. The screens are the same ones as before. It fits any number
  of screens without scrolling (the rows share the height).
- **Light / dark theme** switch in the navigation. The choice is kept on the
  device. Until someone chooses, the device's own setting is used, and it is
  applied before the page paints, so there is no flash.
- **Fixed layout**: the page itself does not scroll or bounce. Forms scroll
  inside the frame. The till does not scroll at all.

## For developers

- `resources/js/Components/Shell/StaffShell.jsx`
  Props: `items` (`[{ key, label }]`), `active`, `onSelect(key)`, `auth`,
  `scroll` (true for forms, false for the till), `reserveTop` (leave room for the
  floating buttons, true by default).
  `useShell()` gives a screen `openMenu`, `closeMenu` and `setLogoutGuard(fn)`:
  return a message from `fn` when logging out now would lose something (for
  example items on a ticket that were not placed) and the shell asks before
  logging out. Return `null` when it is safe.
- A new screen needs a nav item and, optionally, an icon in the `ICONS` map in
  `StaffShell.jsx` (keyed by the item key). Anything without an icon gets a plain
  grid icon.
- Logging out is a normal form post to the `logout` route, as it was in the old
  drop-down, after forgetting which screen was open (`terminalView`). The device
  stays paired to its shop.
- `Layouts/StaffLayout.jsx` is the layout for these roles (no header, the device
  network provider still runs). `Pages/Dashboard.jsx` picks it by role
  (`STAFF_SHELL_ROLES`). Owners, admins and the attendance terminal keep
  `AuthenticatedLayout`.
- `Components/Shell/ThemeProvider.jsx` wraps the whole app (`app.jsx`), and
  `useTheme()` gives `theme`, `setTheme` and `toggleTheme`. It toggles the `dark`
  class on `<html>`, and Tailwind uses `darkMode: 'class'`.
- New screens should use Tailwind `dark:` classes. For screens that have not been
  restyled yet, `resources/css/app.css` has a compatibility layer: when `<html>`
  has the `dark` class, the common gray, stone and pastel utility classes are
  remapped so they read well on a dark background. Printed receipts and tickets
  are always black on white.

## Tests

`tests/js/ui/theme.test.jsx`, `shell.test.jsx`, `dashboards.test.jsx` and
`dashboardPage.test.jsx`.
