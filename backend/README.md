# TripPlan backend (local rewrite)

The API supports trips with inclusive date ranges, activity creation/editing,
local demo sessions, rotating read-only share links, and atomic itinerary
imports. PostgreSQL is required. Use a dedicated **local** database for the
rewrite and a separate disposable database for verification. Existing SQLite
files are neither read nor modified. This ticket does not migrate old demo data.

```sh
cd backend
python -m venv .venv
. .venv/bin/activate
python -m pip install -e '.[test]'
# Start local PostgreSQL first. Example names (replace with your local account):
createdb -h 127.0.0.1 -U "$USER" tripplan_dev
createdb -h 127.0.0.1 -U "$USER" tripplan_test
export TRIPPLAN_DATABASE_URL="postgresql://$USER@127.0.0.1/tripplan_dev"
export TRIPPLAN_TEST_DATABASE_URL="postgresql://$USER@127.0.0.1/tripplan_test"
python -m tripplan.migrate status
python -m tripplan.migrate up
python -m unittest discover -s tests -v
python -m uvicorn tripplan.main:create_app --factory --host 127.0.0.1 --port 8000 --no-proxy-headers
```

Do not commit database connection strings containing credentials. Put them in
your local environment or use libpq's password file; do not point test commands
at a production or shared server. The tests make and remove unique schemas in
the disposable database, including a two-process API restart test.

## Migrations and rollback

- `0001` creates trips, activities, share-link storage and demo sessions using native UUID/date types.
- `0002` adds the itinerary revision. `python -m tripplan.migrate up` is repeatable.
  The server verifies migrations at startup without changing the database.
- To roll back, stop the API and back up the dedicated database first, for
  example `pg_dump --format=custom --file=tripplan-backup.dump tripplan_dev`
  with the same local connection settings. Run
  `python -m tripplan.migrate downgrade --target 1` to remove revision tracking
  while retaining trips and activities. The current app only runs on schema 2.
  Applying 0002 again resets revisions to zero: restart app and clients before
  accepting writes; never do this as a live operation. A downgrade to 0
  requires `--allow-data-loss` and removes all app tables and their data. Use
  that only on a disposable database.
- Do not deploy this milestone: account identity and per-user access are separate work.

## API

Host and socket peer checks limit this API to loopback, and writes reject
all browser Origins except the exact configured frontend origin
(`TRIPPLAN_FRONTEND_ORIGIN`, default `http://127.0.0.1:5173`). Loopback CLI
requests with no Origin header still work. Use a **local** same-origin frontend proxy for
`/api`. Never expose the API or that proxy publicly or on a LAN. A request
to sign in opens a session for the single synthetic owner; it checks no real
identity. Anyone on the same computer can open their own local demo session.
The cookie works over local HTTP by design. These are not production auth
or TLS protections. Do not use the local demo for private/real data.

- `GET/POST/DELETE /api/session`: check, create, and fully revoke a local
  session. The cookie is HttpOnly and SameSite=Strict; only its SHA-256
  digest is stored. Sessions last 12 hours, or until sign-out.
- Signed-in demo sessions can list, create and edit trips. The owner details
  report `access: "owner"`. Trip details return a `revision` read consistently
  with the activities. An activity PUT requires that value as `expectedRevision`;
  stale edits return 409. Only one edit from a snapshot can win.
- `POST /api/trips/{id}/share-link` creates a new read-only key each call,
  invalidating the previous one. An anonymous client can send that key in
  `X-Trip-View-Key` when reading this specific trip and receives
  `access: "viewer"`. Share keys are not production or remote URLs.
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
(`utils/`). Still pending: real identity and
authorization, production deployment, and the other TripPlan feature areas.
