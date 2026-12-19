# Itinerary settings browser check

Run `browser.py` with Python Playwright and Chromium against **disposable loopback services only**. The script seeds a fresh four-day synthetic trip per profile and uses the backend's `FixtureIdentity` from `backend/tests/identity_fixture.py`. This verifies the frontend, HTTP API, and PostgreSQL together; it is not a Supabase authentication test.

1. Start a disposable PostgreSQL instance and set `TRIPPLAN_DATABASE_URL`. From `backend/`, apply `python -m tripplan.migrate up`.
2. From that same directory, start the API: `PYTHONPATH=.:tests python -c 'import uvicorn; from identity_fixture import FixtureIdentity; from tripplan.main import create_app; uvicorn.run(create_app(identity=FixtureIdentity()), host="127.0.0.1", port=8000, proxy_headers=False)'`. Never start this fixture against a shared database.
3. Start Vite from `frontend/` with `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort`; do not configure live Auth for this run.
4. Set `TRIPPLAN_BROWSER_EVIDENCE` to a local output directory. Optionally set `TRIPPLAN_CHROMIUM_PATH` for an existing Chromium binary. Run `python tests/e2e/itinerary-settings/browser.py` from the repository root.

The test checks desktop English (1280 × 720), touch-emulated mobile Vietnamese (390 × 844), actual add/edit/delete requests, persisted title and default schedule view after reload, absence of horizontal page overflow, map link attributes without opening an external site, and read-only viewer controls. It saves screenshots of the populated itinerary and both settings dialogs for both profiles.
