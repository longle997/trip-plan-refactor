# TripPlan backend

FastAPI uses PostgreSQL for trips and Supabase Auth for account identity. For
local work keep the app on loopback and use only a disposable Supabase provider
and test data. To host it, follow the
[Supabase and Vercel setup](../docs/deploy-supabase-vercel.md).

## Setup

Start PostgreSQL and a disposable [local Supabase stack](https://supabase.com/docs/guides/local-development/cli/getting-started).
Use Auth email/password with email confirmation enabled. Allow these exact
redirect URLs: `http://127.0.0.1:5173/auth/verify` and
`http://127.0.0.1:5173/auth/recovery`. Use a local mail catcher, not real SMTP
delivery. Do not set a service-role key in browser config.

Configure the following in the backend environment (not in Git):

- `TRIPPLAN_DATABASE_URL`: dedicated TripPlan PostgreSQL DSN, separate from your original app.
- `TRIPPLAN_SUPABASE_AUTH_URL`: disposable Supabase Auth URL including `/auth/v1`
  when using the Supabase project's gateway.
- `TRIPPLAN_SUPABASE_PUBLIC_KEY`: the same project's publishable key.
- `TRIPPLAN_FRONTEND_ORIGIN`: the one origin the browser uses (default
  `http://127.0.0.1:5173`). A loopback origin limits the API to this machine. A
  hosted deployment sets its public `https://` origin.
- `TRIPPLAN_TEST_DATABASE_URL`: known disposable loopback PostgreSQL DSN for regression tests.
- `VIETMAP_ENABLED` and `VIETMAP_API_KEY`: server-only. When both are set, Vietnam destinations use Vietmap Autocomplete (Nominatim remains the international and fallback provider). Never set a `VITE_VIETMAP` browser variable.

```sh
cd backend
python -m venv .venv
. .venv/bin/activate
python -m pip install -e '.[test]'
python -m tripplan.migrate up
python -m unittest discover -s tests -v
python -m uvicorn tripplan.main:create_app --factory --host 127.0.0.1 --port 8000 --no-proxy-headers --no-access-log
```

Frontend configuration is documented in the [project README](../README.md).
The app fails to start if required backend Auth settings are missing; the
credential-free login endpoint and cookie are gone. On protected requests the
API asks the configured Auth service to verify the bearer token. Auth rejects the
token of a signed-out session, so the API keeps no session list of its own; run
`scripts/check_signout.py` to confirm this against a new provider. Missing or
revoked identities cannot use owner routes. Auth outages are not treated as
valid sessions.

## Migrations and rollback

- `0001` creates trips, activities, share links and the historical demo session table.
- `0002` adds the itinerary revision and concurrent-edit checks.
- `0003` binds new trips to a verified Supabase user ID and clears historical demo sessions.
  Existing rows are preserved but unassigned. Neither real account sign-in nor
  an old demo share URL may claim them. Assigning past trips requires its own
  reviewed mapping and migration. SQLite is not read.
- `0004` stores owner-granted editor access; rolling it back removes editor grants.
- `0018` enables row-level security on every TripPlan table, with no policies, so
  only the owning role can read them. A later migration that adds a table must
  enable it too; a test checks this.
- On a Supabase database, migrate as the role from `scripts/supabase_setup.sql`.
  The runner refuses to create tables in `public`, which the Data API exposes.
- Back up before migrating. Rolling back below schema 3 drops ownership values;
  do not switch back to the demo app with real data. The current application
  requires schema 4 and never applies migrations automatically.

## Disposable browser verification

Run `frontend/scripts/auth-qa/browser.py` with Playwright and Chromium once both
apps are running on loopback. Its pinned standalone setup uses the official
`supabase/gotrue:v2.199.0` image, disposable PostgreSQL 17, and
`frontend/scripts/auth-qa/mailbox.py` (requires `aiosmtpd==1.4.6`). Configure
the standalone service with database search path `auth,public`. Run its
`auth migrate` command before `auth serve` and restrict its SMTP sink to
`@example.test`. With the Vite testing proxy, route `/auth/v1` to the
loopback Auth service using `TRIPPLAN_AUTH_TARGET`; the standalone service
uses `/auth/v1/verify` for its signup and recovery email paths and
`http://127.0.0.1:5173/auth/v1` as its external Auth URL.

Set `TRIPPLAN_QA_MAILBOX` to the private local mail folder, `TRIPPLAN_QA_EVIDENCE`
to a separate output folder, and `TRIPPLAN_QA_CHROMIUM` if using an existing
Chromium binary. Never upload SMTP messages, Auth logs, or the short-lived
test token. The restart test needs a verified test token in
`TRIPPLAN_AUTH_TEST_ACCESS_TOKEN`; the browser test writes a mode-0600
`restart-token` next to the evidence folder. Delete that token and the SMTP
contents after the test. Without a disposable verified token the test reports
a skip, not a pass.

## API

The browser reaches `/api` on the same origin as the app: through the Vite proxy
locally, and through the `vercel.json` rewrite when hosted. Writes reject browser
Origins other than `TRIPPLAN_FRONTEND_ORIGIN`, and the Host header must match it.
With a loopback origin, peer checks also limit the API to this machine. Do not
expose a local API or proxy to the public or to a LAN.

Vercel limits a request body to 4.5 MB. The browser shrinks larger photos before
upload, to at most 3 MB for one photo or for all pictures in a workbook.

- `GET /api/session` reports whether the request has a current verified account.
- Password and email verification operations go directly to Supabase through
  its official client. TripPlan never handles account passwords.
- Owner and active editor can read a private trip and edit its itinerary. Only
  the owner can list or change editor grants or rotate read-only links. A
  current view-only link never grants write access.
- The grant records an email as pending. The first matching, verified
  email/password account binds it to its stable account ID when it opens
  the trip or lists trips. The OAuth/SSO account model is out of scope;
  do not configure multiple verified identities for a single email.
  An owner can revoke a pending or active grant without sending email.
- Editor mutations and owner permission changes serialize on the trip row.
  Authorization is rechecked after obtaining the write lock. Requests begun
  after revocation or link rotation cannot use the old access.
- Trip details include a `revision`; stale activity updates return HTTP 409.
- `POST /api/trips/{id}/share-link` creates a new read-only key each call,
  invalidating the previous one. An anonymous client can send that key in
  `X-Trip-View-Key` when reading this specific trip and receives
  `access: "viewer"`. The browser keeps the key in the URL fragment
  (`/trips/{id}#key=…`), which is not sent to the server or its request logs.
- `POST /api/trips/{id}/itinerary-import` accepts parsed JSON, not file uploads:
  `{mode, days: [{date, activities: [{title, time, location, notes}]}]}`.
  Each day is unique and inside the date range. Up to 1,000 activities
  can be imported per request. Append preserves existing rows; Replace
  affects only listed days. In Replace mode each day also includes
  `expectedActivityIds`, the IDs shown at preview time (use `[]` if empty),
  and the request includes the current trip revision as `expectedRevision`.
  Omit both in Append mode. Either an intervening itinerary write or a targeted
  ID mismatch rejects the whole replacement with `409`; rerun the preview.
  Both modes are atomic. Revisions are trip-wide, so a change on a different
  day can also cause a conflict, conservatively preventing data loss.

The code separates HTTP routing (`endpoints/`), business rules (`services/`),
storage (`repositories/`), data contracts (`models/`), and common helpers
(`utils/`). Still pending: editor invitations and file storage outside the database.
