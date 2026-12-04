# Rukn — interface design system

This document can be imported into Google Stitch as the design context for future screens. The production implementation lives in `web/src/studio-theme.css`, `web/src/rukn-olive.css` and React components under `web/src/`.

## Product and direction

Rukn is a private Arabic RTL workspace for the shop owner and sales agents. The main jobs are recording an order, following Darb Assabil shipping, seeing payment and commission, and acting on notifications. Design for a phone first, then a desktop dashboard. Show real operational information before decoration. Keep the original Rukn wordmark.

## Visual language

- Linen green background `#f2f4ed`, off-white surfaces `#fffefa`, pale sage inset surfaces `#ebefe4`.
- Deep forest `#213c2e` for mastheads and selected navigation, olive `#344f30` for primary actions, and pale leaf `#dce9a6` for highlights on dark surfaces.
- Use separate semantic colors for shipping (slate blue), completed (green), postponed (amber), and failed or returned (muted red). Keep visible text labels.
- Fine border `#d7ddcf`, shallow shadows and a subtly squared corner on feature panels. Use the angular frame motif only on large accent panels.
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
