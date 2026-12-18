# Implementation r1 — Correct trip fund amounts

## Changes
- The cost tab lets owners and editors correct the initial fund and each existing top-up. Individual top-ups are visible with edit controls; viewers see the amounts without edit controls. Corrections use the existing strict revision check and whole-VND validation.
- The backend validates and updates the initial amount and each existing contribution by trip and ID in the revision-checked transaction. Existing contributions cannot be removed or reordered; new contributions can still be appended. Unrelated trip contents and existing IDs are preserved.
- New forward migration `supabase/migrations/20261206000002_edit_fund.sql` removes the original initial-amount immutability trigger. Amount constraints remain. Updated schema and requirement documentation reflects the approved behavior.

## Verification
- Backend RED: `test_correct_initial_and_one_top_up_preserves_other_entries` failed with `Original fund cannot be changed or removed` before the change. GREEN after migration and implementation. It also checks persistence, unchanged second contribution, stale revision, invalid amounts, removal/reordering and unauthorized access.
- Frontend RED: new fund-edit test failed because edit controls were absent. GREEN: `node --test src/fund.test.js` passed 4 tests, covering corrections, validation, view-only controls and strict revision submission.
- `npm test` in `frontend/`: 46 passed; existing Vite WebSocket port-in-use warnings occurred.
- `npm run build` in `frontend/`: passed.
- `PYTHONPATH=/tmp/tripplan-verify-deps:. TRIPPLAN_TEST_DATABASE_URL=postgresql://postgres:local_test@127.0.0.1:55475/postgres python3 -m unittest discover -s backend/tests`: 42 passed against disposable PostgreSQL with synthetic Supabase roles/Auth table.
- `supabase/tests/schema_integrity.sql`: passed with `psql -v ON_ERROR_STOP=1` against the disposable database and rolled back.
- `git diff --check`: passed.

## Limitations and handoff
The isolated tests do not verify real Supabase or a browser end-to-end flow. No existing database or deployed service was changed. The migration must be applied before deploying the backend change. The disposable database was removed after testing. Existing uncommitted work was preserved.

Exact scoped review payload: `/tmp/edit-fund-review.json`, SHA-256 `b921389fe4bb8fe235b89e5ef6a148c91fd8aa353339d4dab5e924ac2226f788`. Independent review is pending, not yet claimed as passed. After approval of this implementation revision, recheck the snapshot and dispatch the independent reviewer.
