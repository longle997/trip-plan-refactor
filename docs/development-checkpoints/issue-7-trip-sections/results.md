# Issue #7 · Lodging, transport, favorites and custom sections

- Added the lodging table and mobile cards, rides/rentals and Check-in/Food subtabs, and named custom sections. Editors can add, edit and confirm removal of rows. Names and visible details are searchable, including Vietnamese without accents.
- Custom sections and lodging/ride/rental columns support stable IDs, reorder, rename, typed values and exact confirmation before clearing a column's data. Navigation order/visibility stays separate from row content.
- Links to maps use the existing validated Maps helper. Viewer links show saved rows but no phone numbers, edit actions or section settings. Concurrent edits use the trip revision and the same authorization lock as the rest of the workspace.
- Compared the implemented desktop tables and mobile cards/dock, tabs, and horizontally scrollable custom grid with the corresponding approved original Figma frames. The functional search and bilingual controls are intentional differences; the comparison is not a pixel-parity claim.
- Independent review caught a ride date-order mismatch. The API now rejects arrivals dated before departure and has a regression test.
- Photos and receipts are tracked in #10. General polls are tracked in #9. No code was merged or deployed.

## Verification

- Python: 57 passed, no skips, using disposable PostgreSQL and local GoTrue 2.199.0, including API process restart and workspace-specific persistence, authorization, scoped column edits and migration tests.
- Frontend: 27 passed, no skips. TypeScript/Vite production build passed with the existing large-chunk warning.
- Chromium: passed four profiles, including #7 workspace and #6 navigation/roster at 1280×720 desktop (EN) and 390×844 touch (VI). Used four populated days, the real UI/API and disposable Auth. Verified editor and reader views after reload, accent-insensitive search, a wide custom table whose far-right action could be reached by touch, and phone redaction.
- Desktop and mobile screenshots checked against the approved original Figma. Browser scripts under [tests/e2e](../../../tests/e2e). Synthetic data only; no physical device, production deployment or hosted service tested.
