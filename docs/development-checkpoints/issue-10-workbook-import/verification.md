# Reproduce workbook verification

Use a disposable PostgreSQL database, the local Supabase Auth test setup, and Chromium. Do not use production databases, trips, accounts, or attachments.

1. Install the frontend and backend dependencies for this checkout. Migrate the empty PostgreSQL database through the latest migration.
2. Generate a four-day test workbook and error cases:

   ```sh
   node tests/e2e/workbook-import/create-fixtures.mjs /tmp/tripplan-workbooks
   # This QA-only helper uses openpyxl and Pillow.
   python tests/e2e/workbook-import/add-fixture-pictures.py /tmp/tripplan-workbooks
   ```

3. Start the API and frontend on loopback using the same disposable Auth setup as the other browser tests. Run the workbook browser suite with `TRIPPLAN_BROWSER_EVIDENCE`, `TRIPPLAN_CHROMIUM_PATH`, `TRIPPLAN_WORKBOOK_FIXTURES=/tmp/tripplan-workbooks`, and the Auth environment set. The script checks desktop English at 1280 × 720 and mobile Vietnamese at 390 × 844.
4. Run `npm test && npm run build` in `frontend` and `python -m unittest discover -s tests -v` in `backend` with the disposable database configured. Supply a short-lived test Auth access token for the restart regression.

## Compatibility and rollout checks

- All eight original sheet names are supported. English itinerary remains an alias; the other template sheets retain the original Vietnamese headers. The old itinerary-only API still exists.
- A populated Append creates new itinerary days, as in the original. If a date already belongs to a trip day, the operation fails rather than combining different days without confirmation.
- Replacing the itinerary can unlink expenses from old activities. The expenses themselves are not removed unless that worksheet is explicitly replaced and settlement rules permit it. The preview warns about the unlink.
- Imported expenses match exactly one normalized active roster name and use the original all-members split. An unknown or ambiguous payer rejects the whole workbook. Importing legacy expense rows does not itself start manual settlement; once settlement has been used, membership imports and expense replacements are protected.
- Workbook attachments accept embedded PNG/JPEG on populated Lodging or Food rows, or one receipt on an Expense row. GIF/WebP supported by the original parser, external images, charts and embedded objects are rejected here instead of silently skipped. Manual attachment management outside workbook import was not part of this verification.
- The server caps images at 4,500,000 bytes each, 12,000,000 bytes combined, and 16 million pixels per image. The workbook request is bounded at 50,000,000 encoded bytes. A production reverse proxy may need a compatible limit. Production hosting, a live Supabase project, and physical phones were not tested.
- Migrations add settlement history and private attachment records. Use a backup or a forward migration for live rollback; the downgrade checks guard data-bearing tables and settlement history.
