# Add Day (D25/M25) and trip rename (D27/M27)

Date: 22 December 2026 (Asia/Ho_Chi_Minh). Branch: `cursor/issue-11-add-day-rename-8f7a`, based on `main` 673f65e.

## Starting state

The unpushed 22 December checkpoint (424b138 / bf81f1d) was unavailable. The work it was expected to hold (photos, Guest/Editor member modes, Add section, Reorder, Create trip with undated trips and migration 0017) is already on `main` 673f65e, so nothing was rebuilt. Five browser scripts failed on unmodified `main` because of renamed labels or measuring a dialog mid-animation; only the scripts changed.

## Gaps reproduced, then fixed

- Add Day reused Day settings: extra description, no suggested date, "Save day" button. It is now a focused dialog with "Date · optional" and "Add day". It suggests the day after the last itinerary day, skips used dates, and stays blank when the last day has no date. A duplicate date keeps the dialog open with an error.
- There was no title-only editor. A pencil beside the trip title now opens one for owners and editors. It sends the current itinerary mode with the revision it was opened at, so only the title changes and a stale dialog is rejected.
- Dating an undated trip did not update the dashboard. Trip `startDate` / `endDate` are now read from the dated itinerary days, for both the list and the trip detail. This also covers edited, added, deleted and imported days. No schema change; the stored `trips.start_date` / `end_date` columns keep their creation values.

## Local verification

Disposable PostgreSQL 16 and Supabase Auth v2.199.0, synthetic data.

- Backend: 99 tests, 98 passed, 1 skipped (service restart, run separately with a disposable Auth token: passed).
- Frontend: 53 tests passed; production build passed with chunk-size warnings.
- Python browser scripts: all 19 test scripts passed, including the new `tests/e2e/itinerary-settings/add-day-rename.py`. `tests/e2e/four-day.mjs` was not run; it targets the old demo sign-in.
- Desktop 1280 × 720 and emulated mobile 390 × 844 compared with Figma frames 3:3912, 3:8668, 3:4368 and 3:9018.

## Known differences and remaining work

- The date field uses the native browser picker, and the first field takes focus when a dialog opens; the Figma frames show a plain unfocused box.
- Not run: real devices, the full four-day integration and the 106-state audit.
- Next: multi-day settings D26/M26 and the later items on #11.

## Merge and deployment

Not merged to `main`, no pull request, not deployed.
