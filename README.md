# TripPlan rewrite

A from-scratch implementation of TripPlan. Keeps the original app as the
visual and behavior reference, not as source code. The current milestones cover the **local trip lifecycle** (list, create with
dates, add/edit activities, reopen), verified Supabase accounts, read-only share
links, and Excel import. This is not full feature parity, and nothing is deployed
yet. Keep the local app on loopback and use synthetic data. To host it, follow
[docs/deploy-supabase-vercel.md](docs/deploy-supabase-vercel.md).

- `frontend/`: React + TypeScript + Vite, Tailwind and shadcn/ui.
  Screens and translations are owned by features; global styles only set up
  Tailwind and shared theme tokens.
- `backend/`: FastAPI with endpoints, services, repositories, models and
  utilities. This milestone uses PostgreSQL with explicit versioned migrations.
- `frontend/scripts/auth-qa/`: real Auth email journeys in Chromium on desktop
  (1280 × 720) and emulated mobile (390 × 844).
- `docs/superpowers/plans/`: accepted direction, API contract, and milestone
  checklist. `docs/development-checkpoints/`: verification state.

## Run locally

On Windows without WSL, follow [docs/run-locally-windows.md](docs/run-locally-windows.md).

Set up disposable PostgreSQL and Supabase Auth using the [backend README](backend/README.md), then open two terminals:

```sh
# In backend/, with backend .venv activated:
python -m tripplan.migrate up
python -m uvicorn tripplan.main:create_app --factory --host 127.0.0.1 --port 8000 --no-proxy-headers
```

```sh
# In frontend/, using Node 24 and the same disposable Supabase service:
export VITE_SUPABASE_URL="<disposable Supabase project URL>"
export VITE_SUPABASE_PUBLISHABLE_KEY="<publishable key only>"
npm ci
npm run dev -- --host 127.0.0.1
```

Open http://127.0.0.1:5173. Use **Sign in** to create a disposable account and verify its email, or sign in to a verified test account.

- **Sign out** revokes the current Supabase session. Other sessions are not signed out.
- **Share trip** creates a read-only URL with its key in the fragment (`#key=…`).
  Anyone with the link who can reach the app can view the trip. Rotating it
  invalidates the previous link. A local link works only on the same machine.
- **Import Excel** downloads an English or Vietnamese itinerary template.
  Append keeps existing activities; Replace only affects dates in the sheet,
  requires confirmation, and stops if the itinerary changed since
  preview. Other sections and embedded images are not supported in this slice.

## Verify

- In `backend/`: set `TRIPPLAN_TEST_DATABASE_URL` to a disposable local database and run `python -m unittest discover -s tests -v`.
- In `frontend/`: `npm test && npm run build`.
- See the [Auth integration setup](backend/README.md#disposable-browser-verification) for the real mail and browser run. The previous `tests/e2e/` runner was written for credential-free demo sign-in and is not an Auth verification runner.
