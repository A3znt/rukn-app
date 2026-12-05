# Rukn — interface design system

This document can be imported into Google Stitch as the design context for future screens. The production implementation lives in `web/src/studio-theme.css`, `web/src/rukn-sand.css` and React components under `web/src/`.

## Product and direction

Rukn is a private Arabic RTL workspace for the shop owner and sales agents. The main jobs are recording an order, following Darb Assabil shipping, seeing payment and commission, and acting on notifications. Design for a phone first, then a desktop dashboard. Show real operational information before decoration. Keep the original Rukn wordmark.

## Visual language

- Pale sand background `#f5efe7`, off-white surfaces `#fffdf8`, cream inset surfaces `#f0e6d9`.
- Muted espresso `#5b4337` for mastheads and selected navigation, soft brown `#694e3e` for primary actions, and oat `#efe0cb` for highlights on dark surfaces.
- Use separate semantic colors for shipping (slate blue), completed (green), postponed (amber), and failed or returned (muted red). Keep visible text labels.
- Fine border `#e3d5c7`, shallow shadows and a subtly squared corner on feature panels. Use the angular frame motif only on large accent panels.
- IBM Plex Sans Arabic. Use Arabic sentence case, clear numerals, and no all-caps UI labels.

## Layout and components

- Desktop: 250 px light navigation rail with a dark active item, 70 px top bar, content up to 1320 px, generous whitespace.
- Mobile: compact 64 px top bar, five actions in a fixed bottom navigation, central new-order action, 14 px page margins.
- Overview: a compact dark masthead with current work counts and a prominent new-order button; then metric cards, state shortcuts, daily review, activity, and recent orders.
- Order lists: customer and status first, then location, order code, product, date, and amount. Use direct row opening. Filters scroll horizontally on narrow screens.
- Order form: numbered sections for customer, destination, products, and payment; each input has a visible label, clear focus, and sufficient touch target. Keep the final amount and submit action visible at the end.
- Wallet and team: ledger-like money hierarchy, with earned, paid, and due clearly distinct. Never infer a commission before delivery.
- Notifications: brief title, explanation, source state, and one clear action.

## Interaction and accessibility

- RTL throughout. Phone numbers, SKUs, and tracking codes keep LTR direction where shown.
- Minimum 42 px touch targets where practical, visible keyboard focus, descriptive button labels.
- Motion uses a short 180–260 ms ease; it confirms navigation and feedback rather than delaying content. Respect `prefers-reduced-motion`.
- Avoid horizontal scrolling at 320–390 px viewport widths. Preserve normal vertical scrolling inside forms and drawers.

## Inventory dashboard

Use a quiet summary of ready, in-production, low, and untracked stock. Every summary tile filters the same searchable SKU list. Use a common bar scale for the filtered rows, with text quantities so users can read the results without color. Keep orange shortage cues separate from the beige/brown brand palette. Independent references for dashboard hierarchy and operations overview: [INVENZO](https://www.behance.net/gallery/243159739/INVENZO-Inventory-Management-Dashboard) and [Materio](https://www.behance.net/gallery/242678675/Materio-Supply-Inventory-Management-Dashboard).

## Mobile navigation and charts

Keep Inventory in mobile navigation in place of Account; Account remains under Settings in the main menu. Use accessible RTL reading order, and body typography that does not apply tracking to Arabic script. The daily activity chart and delivery breakdown use actual data with tap/keyboard controls, clear quantities, and short optional motion. RTL navigation reference: [Mobile App Design for Right-to-Left Languages](https://www.behance.net/gallery/151203715/Mobile-App-Design-for-Right-to-Left-Languages).
