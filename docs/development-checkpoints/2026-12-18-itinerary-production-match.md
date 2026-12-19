# Itinerary layout alignment — 2026-12-18

Scope: match the live read-only itinerary's compact day navigation and light
outlines in the rewrite. No work on missing navigation tabs or production data.

- Production reference: a 56 px horizontally scrolling day row on mobile,
  previous/next controls and an all-days toggle on desktop, and
  `rgb(201, 212, 204)` card border.
- Reproduced in rewrite baseline `de6268f`: mobile day buttons wrapped the day
  group to 106 px; both viewports inherited the dark foreground as their card
  outline. A separate resize test initially failed when the selected fourth
  day was out of view after shrinking the desktop window.
- Fix: feature-owned day navigation. Mobile uses one horizontal strip; desktop
  uses previous/next plus All days. Compact dates remain localized and are
  announced as descriptions of the mobile date buttons. Resizing keeps the
  selected tab visible. A dedicated subtle-border token is applied only to
  the changed itinerary surfaces and controls.
- RED → GREEN: actual Chromium runs at 1280×720 and 390×844 found then cleared
  the layout mismatch. Both are now 56 px with the production card border.
  Verified real mobile swipe, desktop next/previous and all-days transitions,
  resize, screen-reader date descriptions, no page-wide overflow, and the
  four-day create/edit/reopen/language flows through Vite, FastAPI and SQLite.
- 4 frontend and 8 backend tests passed; TypeScript/Vite build and diff check
  passed. Independent frontend review found no remaining local blocker.
- Screenshots are of synthetic trip data. The two navigation variants and
  borders were tested, not the missing sections or full visual parity.
  We did not write to production, change the original repository, or push.
