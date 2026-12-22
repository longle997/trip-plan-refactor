# Prepare for a new Supabase project and Vercel

22 December 2026, 13:54 ICT. Code commit `f20f5b1`. Option (a) of the Supabase investigation: keep the refactor's schema, keep PKCE, smaller photo limits, no Supabase Storage. Nothing was deployed and no hosted project was contacted.

## Merge status

22 December 2026, about 14:00 ICT: at Long Nhi's request, `main` was fast-forwarded from `673f65e` to `01a6cfb`, with no PR and no force. This carries the Add Day, rename, day settings, activity day, zero-day and local Windows guide commits as well as this work. A following docs-only commit records this and points the guides at `main`. Issue #11 stays open.

## What changed

- `scripts/supabase_setup.sql` creates the `tripplan_app` role and private `tripplan_v2` schema. Migration 0018 enables RLS on every table with no policies, and the runner refuses the `public` schema on a Supabase database.
- Database connections use no prepared statements and require TLS off this machine.
- The API no longer reads `auth.sessions`. `TRIPPLAN_AUTH_SESSION_DSN` is gone. `scripts/check_signout.py` checks that Auth rejects a signed-out token.
- `TRIPPLAN_FRONTEND_ORIGIN` accepts one public HTTPS origin. Loopback remains the default and still refuses other machines.
- `vercel.json` routes `/api` to FastAPI and everything else to the frontend.
- View keys moved from the query string to the URL fragment. Old `?key=` links no longer work.
- Uploads fit a 4.5 MB request: the browser shrinks photos (3 MB for one photo, or for all pictures in a workbook).
- The sign-up name (`display_name`) is now read.
- The seed script prints a link on the configured origin.

[Setup steps](../../deploy-supabase-vercel.md). [Windows guide](../../run-locally-windows.md).

## Verification

Disposable PostgreSQL 16, local Supabase (Postgres, Auth, pooler) and synthetic data.

- Frontend: 57 tests passed, type check and build passed.
- Backend: 115 tests, 1 restart test skipped, on plain PostgreSQL, on Supabase Postgres as `postgres`, and as `tripplan_app` without superuser or `BYPASSRLS`. The restart test passed separately.
- Through the transaction pooler in `tripplan_v2`: 115 run, 4 skipped (the restart test and 3 that need their own schema).
- Setup SQL run as a non-superuser `postgres`: all checks false. `anon`, `authenticated` and `service_role` are denied, and the Data API does not serve the schema.
- All browser scripts under `tests/e2e/*/` passed (the fixture helper in `workbook-import` is not a test), and so did `frontend/scripts/auth-qa/browser.py`, including password recovery.
- Hosted-like run over HTTPS on a non-loopback host name, with a local stand-in for the `vercel.json` routing: sign-up with name, PKCE email confirmation, a 10 MB photo sent as a 2.0 MB request, a two-picture workbook as 3.6 MB, a fragment share link whose key never reached the server log, and a signed-out token refused.
- `vercel build` succeeded and `vercel dev --local` served `/api` and the SPA fallback.
- Fresh clone: install, migration to 18, API, seed script, frontend tests and build.

## Not checked

Hosted Supabase (including its pooler and sign-out behaviour), custom SMTP, a real Vercel deployment, Windows and physical phones.

## Left out

- Supabase Storage. Photos stay in the database.
- Original features the refactor does not have: trip cover upload, weather hints, journey distance, global admin, activity detail and custom map link, the "Hôm nay" day label, returning to a shared trip after an email link, linked expense amount and payer in the activity form.
- Preview deployments and more than one domain.
- Rate limits and per-user storage limits.
- A foreign key from `trips.owner_id` to `auth.users`.
- Sign-out still covers this browser only, and the minimum password length stays 8.
