# P5-01 — Verify creation and trip-planning journeys

**Phase:** Integration Test
**Sources:** P2-01–P2-04, P4-02
**Outcome:** Authorized travelers can create and maintain a trip across reloads and sessions.

| ID | Scenario / action | Expected result |
|---|---|---|
| J-01 | As a verified user, create trips in day-part and hourly modes, with and without a start date. | Each opens at its itinerary with the correct title, mode and dates; creating while signed out asks for sign-in. |
| J-02 | Edit a title; open from a trip link; navigate home and reopen. | Saved data persists; sidebar recent trips are convenience data, not the source of truth. |
| J-03 | Add days, set/change dates, navigate previous/next and select all days; remove a day and confirm. | Day headings and dates are correct; all-days groups by day, and removal affects only the selected day and activities. |
| J-04 | Add, edit and delete activities, including untimed and undated entries; switch between day-part and hourly views. | Entries and custom fields persist across modes; untimed items are labeled; hourly mode adds no unrequested rows. |
| J-05 | Add, rename, reorder and remove text, time, selection and location columns; edit choices; cancel then confirm removal. | Values persist until confirmed removal; only the selected custom column and values are removed; built-in fields remain. |
| J-06 | Open valid explicit Maps links and generated location searches; submit an invalid link. | Supported links open the expected location; unsafe/invalid links are rejected or safely handled. |
| J-07 | Add, reorder, rename, remove and restore standard and custom sections. | Navigation reflects order; removing a standard section clears its rows, restoring it works, and unrelated sections remain intact. |
| J-08 | Add/edit/remove roster names and phones; add/edit/remove expenses with payer, date, notes and VND values. | Values persist; totals use VND with correct formatting; roster names and payer labels do not grant access. |
| J-09 | Add hotels with optional phone, locations, custom fields and multiple images; preview from different thumbnails and navigate previous/next. | Each gallery opens the selected image for that hotel and respects its boundaries. |
| J-10 | Have multiple editors vote, change and clear votes; test zero votes and tied leaders; confirm hotel removal. | One vote per user; counts and positive ties update; removing a hotel removes its photos/votes and recalculates leaders. |
| J-11 | Add and edit plane/car transit with and without an optional name, date, arrival and phone; add rental business name, phone, location, pickup and return dates; remove one of two similar entries. | The **Tên** column and form show the transport name when provided; unnamed entries remain usable, values and Maps links persist, and unrelated rows remain. |
| J-12 | Initialize fund after expenses already exist; add multiple top-ups, correct initial amount and one top-up, including date, then reload. | Every expense is deducted exactly once; corrected entries persist and unrelated entries remain; negative balance and accurate VND totals are supported. |
| J-13 | Add a top-up without changing its default date, then add/edit another date; open pre-existing undated entries. | New date defaults to local today and is editable; older undated entries remain undated until changed. |
| J-14 | Download the Excel template, fill all supported sheets, preview and confirm replacement; repeat with empty sheets. | Standard sections replace atomically; old row attachments, votes and replaced custom values are removed; trip identity, access, custom sections, cover and fund remain, with balance recalculated. |
| J-15 | Try invalid/incomplete workbook, oversized file, cancel confirmation and stale-revision import. | Errors are shown before replacement; cancellation or conflict leaves saved trip data unchanged. |
| J-16 | Replace and reset a trip cover; create, view and replace an expense bill image. | Images remain associated and accessible after reload; default cover returns on reset and failed replacement preserves prior image. |
| J-17 | Download the updated Excel template and import a transport row with a name; repeat using an older template without the name column. | The new template imports and persists the name; the older template remains valid and produces an unnamed entry. |
| J-18 | Open a pre-existing unnamed transport entry, add a name, edit or clear it, then reload. Try a name longer than 120 characters. | The optional name persists or clears as entered; an excessive name is rejected without changing saved data. |

**Acceptance:** Each applicable case has recorded integrated results, including persistence after reopening. Failures, unsupported behavior and deviations remain visible in the test record.
