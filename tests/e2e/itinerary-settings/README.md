# Itinerary settings browser check

Run `browser.py` with Python Playwright and Chromium against **disposable loopback services only**. The script seeds a fresh four-day synthetic trip per profile and uses the backend's `FixtureIdentity` from `backend/tests/identity_fixture.py`. This verifies the frontend, HTTP API, and PostgreSQL together; it is not a Supabase authentication test.

1. Start a disposable PostgreSQL instance and set `TRIPPLAN_DATABASE_URL`. From `backend/`, apply `python -m tripplan.migrate up`.
2. From that same directory, start the API: `PYTHONPATH=.:tests python -c 'import uvicorn; from identity_fixture import FixtureIdentity; from tripplan.main import create_app; uvicorn.run(create_app(identity=FixtureIdentity()), host="127.0.0.1", port=8000, proxy_headers=False)'`. Never start this fixture against a shared database.
3. Start Vite from `frontend/` with `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort`; do not configure live Auth for this run.
4. Set `TRIPPLAN_BROWSER_EVIDENCE` to a local output directory. Optionally set `TRIPPLAN_CHROMIUM_PATH` for an existing Chromium binary. Run `python tests/e2e/itinerary-settings/browser.py` from the repository root.

The test checks desktop English (1280 × 720), touch-emulated mobile Vietnamese (390 × 844), actual add/edit/delete requests, persisted title and default schedule view after reload, independent day parts, custom column creation, ordering, renaming, values, canceled and confirmed removal, and absence of horizontal page overflow, map link attributes without opening an external site, and read-only viewer controls. It saves screenshots of the populated itinerary, both settings dialogs, and populated custom columns for both profiles.

## Real Supabase regression

For an actual Auth regression, use the same disposable loopback GoTrue, local SMTP, PostgreSQL, Vite Auth proxy, and dedicated read-only session lookup as the scripts under `frontend/scripts/auth-qa/`. Start the ordinary Auth-backed API, not the fixture-identity API above. Set `TRIPPLAN_QA_REAL_AUTH=1` and pass the **disposable** local `GOTRUE_JWT_SECRET` and loopback `TRIPPLAN_SUPABASE_AUTH_URL`. The test creates verified synthetic users only on that provider and signs in through the actual browser form. Never pass a production signing secret, service key, account, or database to this test.

## Add Day, rename and dashboard dates

`add-day-rename.py` takes the same setup and environment variables as `browser.py`. It checks the suggested date, a duplicate date, an undated day, the title-only rename and a stale rename, that dating an undated trip updates the dashboard, and that a viewer gets neither control.

## Day settings

`activity-day.py` uses the same setup. It checks adding to another day, moving an activity from the edit form, a stale move, and deleting from the custom-column grid.

`zero-days.py` uses the same setup. It removes every day, checks the empty itinerary and dashboard, and adds back a day, a first activity and a poll option.

`day-settings.py` uses the same setup. It checks the multi-day save: prefilled dates, a duplicate date, the deletion confirmation (including a double click), swapped and cleared dates with unchanged day IDs and activities, and a stale save.
