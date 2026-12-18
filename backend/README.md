# TripPlan backend

FastAPI service for the Supabase database and the current frontend. The backend verifies Supabase Auth access tokens and enforces trip-specific owner/editor/viewer permissions; the `trip_plan` schema and object-storage credentials remain server-only.

## Local setup

From the repository root, with Python 3.10+ and a local Supabase stack:

```sh
python3 -m venv backend/.venv
. backend/.venv/bin/activate
pip install -r backend/requirements.txt
cp backend/.env.example backend/.env
```

Apply **all** migrations in `supabase/migrations/` to an appropriate local database, including the new pending-editor migration. Do not reset a database containing data. See [`supabase/README.md`](../supabase/README.md). Configure a **private** Supabase Storage bucket and edit `backend/.env` with its name and the local database URL, Supabase URL, publishable key and server-only secret/service-role key shown by `npx supabase status`. The ticket secret must contain at least 32 unpredictable bytes; generate a value with `python3 -c 'import secrets; print(secrets.token_urlsafe(48))'`. Set `API_PUBLIC_URL` to the backend URL reachable by the browser, and `CORS_ORIGINS` to the exact frontend origin(s), separated by commas.

After exporting the server environment, `sh scripts/migrate-with-admin.sh --local` applies migrations to the standard local stack and provisions the initial global administrator using the Supabase Auth Admin API. It checks both URLs are local before running. It never changes an existing account or grants it access by email alone. If Auth user creation succeeds but database registration fails, reconcile the account manually; rerunning does not grant an existing account privileges. The requested initial password is publicly documented and gives full access to every trip: change it immediately, especially outside local development. A plain `supabase migration up` applies SQL only and does not run the Auth bootstrap. For a non-local environment, reconcile and apply the migration separately, then explicitly run `python -m backend.app.bootstrap_admin` with the matching database and Supabase URLs and server credentials.

Enable email confirmations in the target Supabase Auth settings and configure its email provider and allowed frontend redirect URL. The checked-in local configuration enables confirmations after the Supabase services are restarted. The backend also rejects accounts whose email is unconfirmed.

The app does not automatically load `.env`. From the project root:

```sh
set -a
. backend/.env
set +a
uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000
```

Run the storage cleanup worker separately in a terminal with the same server-only environment:

```sh
python -m backend.app.cleanup
```

It processes queued object deletions and periodically queues old, unattached assets. A process crash between object upload and recording metadata can still leave an orphan; production operations need reconciliation against Storage listings. A short-lived process or serverless deployment needs an independently scheduled cleanup worker.

Copy `frontend/.env.example` to `frontend/.env.local` and configure the frontend's `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` as described in [`frontend/README.md`](../frontend/README.md). Its `/api` development proxy forwards to this backend, including image uploads. Never put database credentials, the Supabase secret/service-role key, or the upload ticket secret in frontend code. Existing IndexedDB demo trips are not migrated automatically.

## API and security

The email sign-in callback can include a `tripplan_auth_return` query parameter to bind a shared-trip return to the tab opened from the email. Configure the allowed Supabase Auth redirect URLs to accept the application callback with this parameter. The pending route is stored temporarily in the same browser; an email link opened on a different browser or device requires reopening the trip link.

The frontend-facing routes are `POST /trips`, `GET/PUT/DELETE /trips/{id}`, `POST /trips/{id}/members`, `POST /trips/{id}/share/rotate`, upload initialization/data/completion, and private asset retrieval. `GET /health` only confirms the process is running. The client uses Supabase Auth for sign-in; the backend validates each user access token against Supabase Auth and checks current trip membership under a trip lock on writes. A separate hashed view token authorizes read-only access.

An owner may add an email before sign-up. A pending grant is bound only after Supabase Auth verifies the user and the database confirms a unique matching verified email. The migration requires the trusted backend database role to read the necessary `auth.users` columns; verify permissions in the target Supabase environment.

View-token hashes cannot reproduce prior links. When a raw token is no longer available, the owner reissues the link, invalidating previous links. Images are fetched through the backend with the current session or view token, rather than public object URLs. Once image bytes have been delivered to a browser, revocation cannot erase a previously downloaded copy.

For `PUT`, `DELETE`, membership and rotation operations, send the current revision as `If-Match: "<revision>"`. The backend checks membership and revision under a shared trip lock and commits trip changes atomically. Fund amounts stay exact in PostgreSQL and the frontend calculates aggregates using `BigInt`; a future aggregate API must return decimal strings rather than unsafe JSON numbers.

## Code layout

- `app/main.py` creates the ASGI app, configures middleware, and registers the capability routers in `app/routers/`. The ASGI entry point is still `backend.app.main:app`.
- `app/dependencies.py` handles HTTP dependencies and maps domain errors to the existing API responses.
- `app/store.py` owns the PostgreSQL transaction, trip lock, authorization/revision check, and atomic save. `app/trip_document.py` checks the document envelope without I/O; `app/trip_sections.py` writes the content using the existing cursor; `app/trip_snapshot.py` builds the browser response. Do not commit separately from these helpers or read protected trip data outside the caller's transaction.

## Verification and limitations

Run `python -m unittest discover -s backend/tests` from the project root. PostgreSQL integration tests require `TRIPPLAN_TEST_DATABASE_URL` to point to an explicitly prepared **disposable** database with all migrations and the synthetic test owner; they create/delete test data. Frontend checks: `cd frontend && npm test && npm run build`.

The tests use disposable PostgreSQL and mocked Supabase Auth/Storage. Real Supabase Auth, Storage, phone/cross-device behavior and production deployment require verification in a disposable Supabase environment before release. Authenticated browser requests must use HTTPS outside localhost. See [Supabase Storage access control](https://supabase.com/docs/guides/storage/security/access-control).
