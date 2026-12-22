# Activity day selector (D23/D24/M23/M24)

Date: 22 December 2026 (Asia/Ho_Chi_Minh). Branch: `cursor/issue-11-add-day-rename-8f7a`, on top of the day settings slice.

## Gap reproduced, then fixed

The activity form showed the day as read-only text, and Edit activity carried an extra "Delete activity" button. As in the original app and the Figma frames, "Day" is now a selector of every itinerary day, and delete lives on the row.

## Behavior

- Add activity starts on the shown day (day 1 in All days) and can target any day.
- Changing the day in Edit activity moves the activity to the end of that day. It keeps its ID, and linked expenses stay linked. `PUT .../activities/{activity_id}` takes an optional `dayId`; an unknown or other-trip day returns 404 and a stale revision 409.
- The custom-column grid now has a row Delete button. Before, the edit dialog was its only way to delete.
- The "Time of day" options read "Morning / Afternoon / Evening" (`Sáng / Chiều / Tối` in Vietnamese).

## Differences that remain

- A new activity starts with "From start time"; the original starts with Morning.
- The original hides "Time of day" in clock-time mode; this form always shows it.
- Moving an activity does not change the date of a linked expense. The original form also edits the amount and payer; this one does not.

## Local verification

- Backend: 102 tests, 101 passed, 1 skipped (service restart) at this slice.
- Frontend: 53 tests passed; type check and production build passed.
- Browser scripts `itinerary-settings/activity-day.py`, `itinerary-settings/browser.py` and `itinerary-controls/row-actions.py` passed at 1280 × 720 and 390 × 844. The full suite (all 22 scripts) passed after the zero-day slice.
- Compared with Figma frames 3:3438, 3:3674, 3:8300 and 3:8483.

## Merge and deployment

Not merged to `main`, no pull request, not deployed.
