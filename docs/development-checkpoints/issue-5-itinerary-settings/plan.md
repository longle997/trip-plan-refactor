# Plan: #5 Itinerary editing and trip settings

Base: verified collaboration commit `0c9a5909b34a96395807a22b17af9bdccea22e97` (PR #14). Keep this branch separate; no change to original or main. Original reference: P2-02 itinerary grid requirements and Itinerary.jsx day/settings behavior. Start after #4's implementation; do not merge for the owner.

## Slice 1: Stable days and durable actions

- Add persisted itinerary day IDs and ordering, and an optional displayed date. Backfill the current date range into rows, including empty days, in a disposable database. Map existing activities onto the correct day IDs without rewriting notes or losing rows. Maintain an unambiguous date lookup for existing clients and date-keyed Excel imports; new UI uses day IDs. Do not normalize away undated or out-of-order rows. Use existing date formatting for dated days.
- Add, edit, and remove days and activities with current trip revision on mutations. Day deletion removes its own activities only, with explicit confirmation. Reject deleting the last day; users can leave one undated. Editing a date keeps its activity IDs and data. Save the title and default grouping preference in trip settings. Preserve original roles: owners and active editors can use itinerary controls; viewers cannot change data. Lock the trip before checking permission and revision.
- Keep snapshots atomic and apply stable day navigation on desktop/mobile. Handle no date, no start time, stale save, and permission failures without silently destroying data or repopulating a deleted day on reload.

## Slice 2: Views, maps and custom fields

- Restore original time-of-day and chronological views over the same activities. Preserve notes and support a validated HTTPS Google Maps link or a generated search in a new tab; no arbitrary redirects.
- Add itinerary-scoped reusable custom field definitions for text, time, selection and location; support rename/reorder and option validation. Values are keyed by stable column ID on activity rows, not label. Removal explicitly warns that related values are removed. Use the table's own scroll area on desktop and compact mobile actions; no page-wide horizontal overflow.
- Keep English and Vietnamese labels and the established day navigation and styling. Cross-section custom fields and financial links belong to later tickets.

## Proof

Start with red tests for day migration, undated date editing, destructive confirmations, and stale writes. Verify existing #3/#4 Auth and owner/editor/viewer behavior plus import regressions. Run real PostgreSQL, frontend build/tests, and Playwright at 1280×720 and 390×844 with four populated days; capture new/edit/remove, custom field, map, grouping and reload behavior. Test migration up and safe rollback conditions. Do not migrate live data, publish test data or deploy.

### First checkpoint

RED observed on real disposable PostgreSQL 17.12: both new day-settings acceptance tests failed for the planned gaps. Add-day returns 404 on this baseline; itinerary days do not have stable IDs. These failures are intentional on this development checkpoint, not a regression or review-ready branch.

### Backend checkpoint: stable days

Migration 0005 assigns each existing day a UUID, keeps empty days, and transfers activities without changing their IDs or content. A day can be added without a date or have that date changed without affecting activities. Deletion is revision-checked, requires explicit confirmation, does not affect another day, and cannot remove the last day. Day and activity writes resolve IDs within the locked trip; legacy date-keyed activity routes and Excel imports still resolve existing dated rows. Rollback refuses to lose day settings that the old contiguous range cannot represent.

Verification: ran the backend suite against disposable PostgreSQL 17.12. 37 passed, one process-restart test skipped (requires a synthetic verified Supabase session), zero failures. The two original RED cases now pass. Additional coverage includes confirmed deletion, legacy data migration, safe rollback, and existing role/import regressions. No browser verification, deployment, or merge. The trip summary still carries its original creation range; reconcile how the UI displays the current itinerary dates in the next slice.

Next: wire stable day IDs and nullable dates into desktop/mobile UI and Excel preflight; finish title/default grouping settings, simultaneous-update handling, schedule views, map links and custom columns. Run the full browser and Auth regression matrix before a PR or completion claim.

### UI checkpoint: day and activity controls

- Added bilingual day creation, date editing/clearing, confirmed day deletion, and confirmed activity deletion. Stable day IDs retain the selected day after a date edit and allow planning before a date is set. Viewers have no edit controls. The existing day strip and desktop navigation are preserved.
- Added Google Maps links for recognized HTTPS map URLs or text-location searches; other URL-like values stay plain text. Excel preview preserves the real day ordinal when undated days are present; it cannot import date-keyed rows into an undated day. Import now uses the same authenticated API client as other mutations and accepts editor results.
- Verification: 21 frontend tests passed, production build passed. Real Chromium plus FastAPI and disposable PostgreSQL passed at 1280 × 720 English desktop and 390 × 844 Vietnamese touch emulation. Each profile used a fresh four-day populated trip and checked add undated, add activity, change date without changing ID, reload, cancel/confirm activity deletion, confirm day deletion, viewer controls, map link attributes and page width. See the reproducible browser script under `tests/e2e/itinerary-settings/`. This run used synthetic identities, not the real Supabase provider, and did not open an external map or test a physical device. Backend source unchanged from the previous verified checkpoint.
- Remaining before issue completion: persisted title and default schedule mode, explicit independent day-part assignment plus header behavior, custom column definitions/values and responsive overflow verification, and the integrated Supabase regression pass. Review the trip summary's creation-range label versus changed itinerary dates when integrating settings.

### Trip settings checkpoint

The bilingual Trip Settings dialog saves the trip title and its default grouped/chronological view. Temporary switches do not overwrite the saved preference. PostgreSQL migration 0006 defaults existing trips to grouped, and revision checks reject stale requests before modifying settings. The itinerary header displays the current dated days (or an undated label); the existing trip-list summary retains the creation range.

Verification: 38 backend tests passed on disposable PostgreSQL, one real Auth restart test skipped. All 22 frontend tests and the production build passed. Both four-day browser profiles passed again with saved title and layout confirmed after reload. Synthetic fixture identity only. Screenshots covered both settings dialogs.

Remaining: independent day-part assignment, custom columns and actual dynamic-column use on both sizes, plus real disposable Supabase regression and independent review before a PR.
