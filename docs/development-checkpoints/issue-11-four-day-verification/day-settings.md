# Multi-day settings (D26/M26)

Date: 22 December 2026 (Asia/Ho_Chi_Minh). Branch: `cursor/issue-11-add-day-rename-8f7a`, on top of the Add Day and rename slice.

## Gap reproduced, then fixed

"Day settings" edited one day at a time, with separate save, clear-date and delete actions, and was offered only for a single selected day. It now lists every day with its date and a "Delete day N and its activities" checkbox, as the original app and the Figma frames do, and is available in both the single-day and All days views.

## Behavior

- `PUT /api/trips/{trip_id}/days` saves the whole dialog in one transaction under one `expectedRevision`. The request names every stored day exactly once, either in `days` (kept, with a date or `null`) or in `removedDayIds`. A removal also needs `confirm: true`. Any invalid or stale request changes nothing.
- Day IDs and order are kept. A date change never moves activities, including when two days swap dates.
- Marking a day for deletion adds a confirmation step that lists each day and its activity count. "Back" returns to the form with the edits intact. A double click on "Save" cannot confirm.
- `POST /api/trips/{trip_id}/days` still adds one day.
- Removed: `PUT` and `DELETE /api/trips/{trip_id}/days/{day_id}`, and the per-day settings button in the All days view. The web app was their only caller in this repository.

## Trips with no days

Every day can be removed, as in the original app (still confirmed, atomic and revision-checked). Activities go with their days; linked expenses stay, unlinked.

- The itinerary shows "No days in the itinerary yet." with no day navigation, and Day settings is disabled.
- The trip heading and dashboard show "No date set".
- Add day starts with a blank date.
- Add activity, including "Use option" from a poll, offers "Day 1". Saving creates an undated day and the activity in one revision-checked request, `POST /api/trips/{trip_id}/activities`. It is refused if the trip already has days.
- Workbook import creates its own days.
- `POST /api/trips/{trip_id}/itinerary-import` only fills existing dates, so it rejects every date until days are added.

## Differences from the original app

- Deleting asks for a second confirmation. The original deletes on save.

## Local verification

Disposable PostgreSQL 16 and Supabase Auth v2.199.0, synthetic data.

- Backend after the zero-day change: 105 tests, 104 passed, 1 skipped (service restart, run separately with a disposable Auth token: passed).
- Frontend: 53 tests passed; type check and production build passed.
- Python browser scripts: all 22 test scripts passed, including `itinerary-settings/day-settings.py`, `activity-day.py` and `zero-days.py`. `tests/e2e/four-day.mjs` was not run; it targets the old demo sign-in.
- Desktop 1280 × 720 and emulated mobile 390 × 844 compared with Figma frames 3:4134 and 3:8837.

## Known differences and remaining work

- The date field uses the native browser picker, and the first field takes focus when the dialog opens.
- The mobile description wraps to three lines where Figma shows two, so the sheet is slightly taller.
- The confirmation step has no Figma frame.
- Not run: real devices, the full four-day integration and the 106-state audit.
- Work stops after the activity day selector and zero-day support. The remaining audit mismatches and final acceptance are not started.
- Seen once, not reproduced or compared with the original: a signed-in full load of the dashboard briefly showed the signed-out landing page.

## Merge and deployment

Not merged to `main`, no pull request, not deployed.
