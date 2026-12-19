# TripPlan rewrite

A from-scratch implementation of TripPlan. Keeps the original app as the
visual and behavior reference, not as source code. The current milestones cover the **local trip lifecycle** (list, create with
dates, add/edit activities, reopen) plus credential-free local sessions,
read-only share links, and itinerary Excel import. This is not full feature
parity or production identity. Keep the demo servers on loopback.

- `frontend/`: React + TypeScript + Vite, Tailwind and shadcn/ui.
  Screens and translations are owned by features; global styles only set up
  Tailwind and shared theme tokens.
- `backend/`: FastAPI with endpoints, services, repositories, models and
  utilities. This milestone uses PostgreSQL with explicit versioned migrations.
- `tests/e2e/`: Playwright journeys for 1280 × 720 desktop and 390 × 844
  Touch Chromium, exercising the actual frontend and backend.
- `docs/superpowers/plans/`: accepted direction, API contract, and milestone
  checklist. `docs/development-checkpoints/`: verification state.

## Run locally

Create a dedicated local PostgreSQL database and install Python dependencies using the [backend README](backend/README.md), then in two terminals:

```sh
# In backend/, with backend .venv activated:
python -m tripplan.migrate up
python -m uvicorn tripplan.main:create_app --factory --host 127.0.0.1 --port 8000 --no-proxy-headers
```

```sh
# In frontend/, using Node 24:
npm ci
npm run dev -- --host 127.0.0.1
```

Open http://127.0.0.1:5173 after both processes start. Select **Sign in** to start
a local demo session. No password is needed. Use only synthetic data.

- **Sign out** revokes the local session. It is not Supabase sign-in or account
  management.
- **Share trip** creates a read-only URL for a separate browser on the same
  machine. Rotating it invalidates the previous link. This is not public
  production sharing.
- **Import Excel** downloads an English or Vietnamese itinerary template.
  Append keeps existing activities; Replace only affects dates in the sheet,
  requires confirmation, and stops if the itinerary changed since
  preview. Other sections and embedded images are not supported in this slice.

## Verify

- In `backend/`: set `TRIPPLAN_TEST_DATABASE_URL` to a disposable local database and run `python -m unittest discover -s tests -v`.
- In `frontend/`: `npm test && npm run build`.
- Install Playwright with `cd tests/e2e && npm ci && npx playwright install chromium`.
  From the repository root, run `PYTHON="$PWD/backend/.venv/bin/python" bash tests/e2e/run-local.sh`.
  This starts both services on separate loopback ports, uses and removes a
  unique test schema in `TRIPPLAN_TEST_DATABASE_URL`, and writes screenshots and checks under `test-results/`.
  If using an existing Chromium, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE`.
