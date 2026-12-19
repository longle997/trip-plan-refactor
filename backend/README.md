# TripPlan backend (local rewrite)

The API supports trips with inclusive date ranges, activity creation/editing,
local demo sessions, rotating read-only share links, and atomic itinerary
imports. It uses a fresh local SQLite database.

```sh
cd backend
python -m venv .venv
. .venv/bin/activate
python -m pip install -e '.[test]'
python -m unittest discover -s tests -v
TRIPPLAN_DB_PATH=.local/tripplan.sqlite3 python -m uvicorn tripplan.main:create_app --factory --host 127.0.0.1 --port 8000 --no-proxy-headers
```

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
  report `access: "owner"`.
- `POST /api/trips/{id}/share-link` creates a new read-only key each call,
  invalidating the previous one. An anonymous client can send that key in
  `X-Trip-View-Key` when reading this specific trip and receives
  `access: "viewer"`. Share keys are not production or remote URLs.
- `POST /api/trips/{id}/itinerary-import` accepts parsed JSON, not file uploads:
  `{mode, days: [{date, activities: [{title, time, location, notes}]}]}`.
  Each day is unique and inside the date range. Up to 1,000 activities
  can be imported per request. Append preserves existing rows; Replace
  affects only listed days. In Replace mode each day also includes
  `expectedActivityIds`, the IDs shown at preview time (use `[]` if empty).
  Omit this field in Append mode. If any targeted day's IDs changed, the
  API rejects the whole replacement with `409`; rerun the preview. Both
  modes are atomic.

The code separates HTTP routing (`endpoints/`), business rules (`services/`),
storage (`repositories/`), data contracts (`models/`), and common helpers
(`utils/`). Still pending: PostgreSQL and migrations, real identity and
authorization, production deployment, and the other TripPlan feature areas.
