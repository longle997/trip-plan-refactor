# #5: Itinerary and trip settings

## What changed

- Day IDs persist independently of dates. Editors can add undated days, change/clear a date without moving data to another day, and confirm deletion. Legacy date-based activity calls still work for dated days.
- Trips store a title and default schedule view. Individual activities may have a morning/afternoon/evening selection independent of starting time. Existing plans without an explicit selection still group from the clock. Hourly mode retains untimed rows.
- Itinerary custom columns use stable IDs for text, time, choice and location. Editors can rename, reorder and edit choices, save values from activity forms, and remove a column only after confirming the selected column and its values. Options in use cannot be removed. Horizontal scrolling stays within the grid.
- Trip writes reuse the shared owner/editor and revision checks. Read-only views display data without editor controls. Location links use validated Google Maps URLs or plain-text place searches.

## Verification notes

Test data is synthetic. Neither the original repository nor live trip data was changed. No merge or deployment. The separate trip-list summary still reflects the creation range; the itinerary header reflects current dated days. Later tickets cover other sections, files and full workbook parity.

Reproduce the four-day browser checks via [the browser test instructions](../../../tests/e2e/itinerary-settings/README.md).

Independent review identified a rollback data-loss risk for explicit day parts. The migration now refuses that downgrade, and a PostgreSQL test verifies the saved value and schema version survive the rejected downgrade.

### Final run

| Check | Result |
| --- | --- |
| Backend on PostgreSQL 17.12 with disposable Supabase GoTrue v2.199.0 | 42 passed, 0 skipped, including a real API-process restart |
| Frontend tests, TypeScript and production build | 24 passed, 0 skipped; build passed |
| Browser, English desktop 1280 × 720 and Vietnamese touch-emulated mobile 390 × 844 | Both passed four-day itinerary, Auth and collaboration journeys (six profiles total) |

The itinerary runs used real local Supabase browser sign-in. They checked all-day navigation, no page-wide overflow, an undated day and explicit no-clock day-part, editing the date without losing the activity, confirmed/canceled deletion, saved trip preferences, reorder/rename/remove columns and preserve values, toggle grouping without losing values, reloading data, the read-only viewer, and Map link attributes. The Auth and collaboration runs also checked confirmation/resend/recovery, sign-out, stale edits, and collaborator and share-link revocation. Screenshots were inspected at both sizes. No physical devices, hosted Auth, or live maps navigation were tested.
