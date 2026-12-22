# Run TripPlan locally on Windows without WSL

For the branch `cursor/issue-11-add-day-rename-8f7a`. Use a throwaway Supabase project and synthetic data only. Commands are for PowerShell.

**What was checked (on Linux, from a fresh clone):** install, migration, the session-reader SQL, both servers, the seed script and signing in, with Python 3.12, PostgreSQL 16 and a self-hosted Supabase Auth v2.199.0 reached through the frontend's development proxy. Frontend install, tests and build also passed on Node 24. **Not checked:** Windows, a hosted Supabase project, and the Docker option.

## What you need

| Need | Notes |
|---|---|
| Git, Python 3.11 or newer (3.12 tested), Node 24 | Normal Windows installers. |
| PostgreSQL 16 or 17 for TripPlan's data | The native Windows installer. No Docker. |
| A Supabase project for sign-in | **Required.** A free hosted project works without Docker. TripPlan has no built-in or offline login, and the Auth server used in testing has no Windows build. |
| Docker | Not needed. See [the Docker option](#docker-option-instead-of-a-hosted-project) if you prefer a local Auth. |

Keep TripPlan's tables in the local PostgreSQL, not in the Supabase project: tables in a project's `public` schema can be reached through its Data API with the publishable key.

## 1. Get the code

```powershell
git clone --branch cursor/issue-11-add-day-rename-8f7a https://github.com/longle997/trip-plan-refactor.git
cd trip-plan-refactor
```

## 2. Set up the Supabase project (once)

In the dashboard of a new, empty project:

1. **Authentication > Sign In / Providers:** enable Email, and keep **Confirm email** on.
2. **Authentication > URL Configuration:** set Site URL to `http://127.0.0.1:5173`, and add the redirect URLs `http://127.0.0.1:5173/auth/verify` and `http://127.0.0.1:5173/auth/recovery`.
3. **Authentication > Users > Add user:** create the synthetic account, for example `qa-owner@example.test`, with **Auto Confirm User** ticked. The built-in email service only delivers to your own team members, so don't rely on the sign-up email.
4. **SQL Editor:** create the read-only session reader. The API uses it to check that a signed-in session still exists. Choose a password of letters and digits only.

```sql
create role tripplan_auth_reader login password 'CHOOSE_A_PASSWORD';
grant usage on schema auth to tripplan_auth_reader;
grant select (id, user_id) on auth.sessions to tripplan_auth_reader;
create policy tripplan_reads_sessions on auth.sessions for select to tripplan_auth_reader using (true);

-- Both columns must be true.
select has_schema_privilege('tripplan_auth_reader', 'auth', 'USAGE') as schema_ok,
       has_column_privilege('tripplan_auth_reader', 'auth.sessions', 'user_id', 'SELECT') as column_ok;
```

5. Note three values:
   - the **Project URL**, `https://<ref>.supabase.co`
   - the **publishable key**, `sb_publishable_...` (never the secret or service-role key)
   - from **Connect > Session pooler**: the host, `aws-...pooler.supabase.com`

## 3. Create the local database (once)

```powershell
& "C:\Program Files\PostgreSQL\17\bin\createdb.exe" -h 127.0.0.1 -U postgres tripplan
```

Change `17` to your installed version. It asks for the password you chose when installing PostgreSQL.

## 4. Backend (first terminal)

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e .

$env:TRIPPLAN_DATABASE_URL = "host=127.0.0.1 port=5432 dbname=tripplan user=postgres password=YOUR_LOCAL_PASSWORD"
$env:TRIPPLAN_SUPABASE_AUTH_URL = "https://<ref>.supabase.co/auth/v1"
$env:TRIPPLAN_SUPABASE_PUBLIC_KEY = "sb_publishable_..."
$env:TRIPPLAN_AUTH_SESSION_DSN = "host=<pooler host> port=5432 dbname=postgres user=tripplan_auth_reader.<ref> password=CHOOSE_A_PASSWORD sslmode=require"

.\.venv\Scripts\python.exe -m tripplan.migrate up
.\.venv\Scripts\python.exe -m uvicorn tripplan.main:create_app --factory --host 127.0.0.1 --port 8000 --no-proxy-headers --no-access-log
```

Migration should end with `TripPlan schema versions: 1, 2, ..., 17`. The variables last only for that terminal, and the API does not read `.env` files.

## 5. Frontend (second terminal)

Create `frontend\.env.local` (ignored by Git), for example with Notepad:

```ini
VITE_SUPABASE_URL=https://<ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

```powershell
cd frontend
npm.cmd ci
npm.cmd run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open `http://127.0.0.1:5173` (not `localhost`: the API rejects writes from any other origin) and sign in with the synthetic account.

## 6. Synthetic seed (third terminal)

With both servers running, from the repository root:

```powershell
$env:TRIPPLAN_SUPABASE_AUTH_URL = "https://<ref>.supabase.co/auth/v1"
$env:TRIPPLAN_SUPABASE_PUBLIC_KEY = "sb_publishable_..."
.\backend\.venv\Scripts\python.exe scripts\seed_synthetic.py
```

It asks for the synthetic account's email and password, then creates a four-day trip with seven activities and two members. Running it again creates another trip.

## Docker option instead of a hosted project

Docker Desktop can run without WSL only with its Hyper-V backend, which needs Windows Pro, Enterprise or Education. On Windows Home it requires WSL, so use the hosted project.

With Docker, use the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started): `supabase init`, then in `supabase/config.toml` set `enable_confirmations = true` under `[auth.email]`, `site_url = "http://127.0.0.1:5173"` and the two redirect URLs under `[auth]`, then `supabase start`. Use its API URL (normally `http://127.0.0.1:54321`, plus `/auth/v1` for the backend), its publishable key, and its database on port 54322 for the reader role from step 2. This route was not tried.

## If something fails

| Symptom | Cause |
|---|---|
| `TripPlan database needs migrations` | Run the migrate command with the same `TRIPPLAN_DATABASE_URL`. |
| `Configure the Supabase Auth URL, public key, and read-only session connection` | One of the three Supabase variables is missing in that terminal. |
| Signed in, but "Authentication is temporarily unavailable" | The session reader can't connect or read: check the pooler host, the `.<ref>` suffix on the user, and the two `true` columns in step 2. |
| Saving returns "Local requests only" | The page is not open at exactly `http://127.0.0.1:5173`. |
| `git status` shows changes under `tripplan_backend.egg-info` | Caused by `pip install -e`; undo with `git checkout -- backend/tripplan_backend.egg-info`. |
