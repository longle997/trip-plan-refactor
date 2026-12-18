# P6-01 — Mobile navigation and layout

**Status:** Proposed

**Outcome:** Travelers can reach the home page, their trips, and all trip sections comfortably on a phone.

## Scope

- Inspect the home, sign-in, trip list and workspace at narrow and common phone widths. Keep text, inputs and navigation visible without accidental page-wide horizontal overflow or overlapping controls.
- Adapt the trip header and navigation so itinerary, members, expenses, hotels, transit and custom sections remain discoverable and operable; preserve the active section and the ability to return home or open a trip.
- Keep important creation and sharing actions accessible without relying on hover. Retain existing access rules, desktop behavior and the existing visual identity.
- Support long trip/section names, empty lists and loading/error states without hiding critical controls.

## Acceptance criteria

1. A traveler can sign in, open a listed trip, navigate all available sections, and return home at the tested phone sizes.
2. Primary actions are visible or discoverable, have accessible names and can be used by touch and keyboard.
3. The page has no unintended document-level horizontal overflow; deliberate table scrolling is assessed in P6-02.
4. Desktop navigation and trip data remain unchanged after mobile adjustments.

## Dependencies and evidence

Confirm the mobile layout approach in the phase README. Test with isolated demo/disposable data and record viewport, browser, actions, outcomes and screenshots or other safe evidence. Refer to P5-03 R-01 and R-08.
