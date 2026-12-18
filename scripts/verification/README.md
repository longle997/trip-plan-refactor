# TripPlan browser and API integration

`tripplan-integration.mjs` exercises real browser requests through the Vite
`/api` proxy, FastAPI, and disposable PostgreSQL at 1280 × 720 and 390 × 844.
It signs in, creates a trip, adds a member, records an expense and contribution,
and verifies the saved data after reload. It writes test trips: **never point
the proxy at a shared or production environment**.

1. Start a disposable Supabase stack with all of `supabase/migrations/` applied.
   Create a confirmed synthetic owner with an email ending in `@example.test`.
   A loopback Auth fixture and stand-alone PostgreSQL also work for this smoke
   scenario, but do not verify Supabase Auth or Storage.
2. Start FastAPI with the disposable stack's settings (see `backend/README.md`).
   From `frontend/` run `npm ci`, install a Playwright Chromium if needed, and
   launch Vite on 127.0.0.1 with `VITE_API_BASE_URL=/api`,
   `TRIPPLAN_BACKEND_URL`, `VITE_SUPABASE_URL`, and
   `VITE_SUPABASE_PUBLISHABLE_KEY` set for the disposable backend and Auth.
3. In a separate shell at the repository root, export
   `TRIPPLAN_TEST_FRONTEND_URL` (for example `http://127.0.0.1:5173`),
   `TRIPPLAN_TEST_EMAIL`, and `TRIPPLAN_TEST_PASSWORD`. Optionally set
   `PLAYWRIGHT_CHROMIUM_EXECUTABLE` and `TRIPPLAN_TEST_SCREENSHOTS`.
   Run `node scripts/verification/tripplan-integration.mjs`.
4. Check the two viewport results and inspect the captured Itinerary and
   Settlement screenshots. Delete the disposable stack when finished.

Do not store test credentials, browser state, or screenshot output in Git.
