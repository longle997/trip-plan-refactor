# Issue #10: workbook import and protected pictures

## What changed

- Restored all eight original workbook sheets, legacy itinerary and transit headers, and the English itinerary alias. The preview shows present sheets, row totals, image totals, and the difference between Append and Replace. Row errors identify the exact worksheet and Excel row.
- Added one revision-checked database transaction for workbook data and its attachments. Unselected worksheets stay intact; header-only sheets clear their own domain only with confirmed Replace. Invalid rows and stale revisions do not commit partial changes.
- Added protected PNG/JPEG workbook photos and receipts for lodging, food, and expenses. Image reads follow trip access and link rotation. Removing or replacing an owning row also removes its attachments.
- Compared the desktop dialog and mobile sheet to the original Figma reference. The populated preview now needs more space for per-sheet counts and safety warnings. Its actions stay visible on a small screen. The comparison is not a pixel-identical claim.

## Verification

- Backend: 86 tests passed, 0 skipped, including real PostgreSQL and Auth restart, original itinerary API, data rollback, permissions and attachment downgrade protection.
- Frontend: 47 tests passed, 0 skipped, and the production build succeeded. Existing bundler warnings remain.
- Chromium, disposable GoTrue and PostgreSQL: desktop English 1280 × 720 and mobile Vietnamese 390 × 844 both passed the eight-sheet four-day import, reopen and embedded lodging/food/receipt images, viewer link rotation, bad payer leaving the trip unchanged, stale preview rejection, and a fresh header-only replace that removes just the food rows and their images.
- The same run passed two additional desktop/mobile roster and navigation profiles. No production services, physical devices, or live data were used.

See [reproduction steps and compatibility notes](verification.md). The side-by-side visual comparison and screenshots were delivered privately. This work does not deploy the application; release verification continues under #11.
