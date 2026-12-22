# Host TripPlan on a new Supabase project and Vercel

For the branch `cursor/issue-11-add-day-rename-8f7a`. Supabase holds sign-in and the database. Vercel serves the frontend and the FastAPI backend on one address (`vercel.json`). Commands are for PowerShell.

**Not checked:** a hosted Supabase project, custom SMTP or a real Vercel deployment. Everything was run against a local Supabase stack, `vercel build` and `vercel dev`.

Never put the database password, the service-role key or the secret key in Git, chat or a `VITE_` variable.

## 1. Create the Supabase project

1. In the [Supabase dashboard](https://supabase.com/dashboard), choose **New project**. Do not reuse the original app's project. Pick the region closest to your users (for Vietnam, Singapore) and save the database password.
2. Open **SQL Editor**, paste [`scripts/supabase_setup.sql`](../scripts/supabase_setup.sql), replace `CHANGE_ME` with a long password of **letters and digits only**, and run it. The result must be `false` in all five columns. Keep this password for steps 3 and 5.
3. **Project Settings > Data API:** turn the Data API off. TripPlan does not use it, and sign-in does not depend on it. If you keep it on, never add `tripplan_v2` to the exposed schemas.
4. Press **Connect** and copy the **pooler host** (`aws-...pooler.supabase.com`). Note the **project ref** (the `<ref>` in `https://<ref>.supabase.co`) and the **publishable key** (`sb_publishable_...`) from **Project Settings > API Keys**.

## 2. Create the Vercel project

Deploy with the CLI. Connecting the Git repository instead would redeploy on every push to the chosen branch.

```powershell
git clone --branch cursor/issue-11-add-day-rename-8f7a https://github.com/longle997/trip-plan-refactor.git
cd trip-plan-refactor
npx.cmd vercel@latest login
npx.cmd vercel@latest link
```

In `link`, create a **new** project with the repository root (`./`) as its directory, and answer **No** if asked to connect the Git repository. Then:

```powershell
npx.cmd vercel@latest project update <project-name> --framework services
```

In the Vercel dashboard:

- **Settings > Domains:** note the production domain, for example `https://<project-name>.vercel.app`. This is `<app>` below.
- **Settings > Functions > Function Region:** choose the region that matches Supabase (Singapore is `sin1`). The default is in the United States, which makes every database query slow from Singapore.

[Vercel Services](https://vercel.com/docs/services) is in beta.

## 3. Create the tables

From the clone, with Python 3.11 or newer. Use port **5432** (session pooler) here:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e .
$env:TRIPPLAN_DATABASE_URL = "host=<pooler host> port=5432 dbname=postgres user=tripplan_app.<ref> password=<role password> sslmode=require"
.\.venv\Scripts\python.exe -m tripplan.migrate up
cd ..
```

It must end with `TripPlan schema versions: 1, 2, ..., 18`. Then run this in the SQL Editor:

```sql
select schemaname, count(*) as tables, bool_and(rowsecurity) as all_have_rls
  from pg_tables
 where schemaname in ('public', 'tripplan_v2')
 group by schemaname;
```

Expect one row: `tripplan_v2`, `19`, `true`.

Run the same command again after pulling code that adds a migration, before deploying it.

## 4. Configure sign-in

In the Supabase dashboard:

1. **Authentication > Sign In / Providers:** enable **Email** and keep **Confirm email** on. Set the minimum password length to 8, which the sign-up form already requires.
2. **Authentication > URL Configuration:** set Site URL to `https://<app>`, and add the redirect URLs `https://<app>/auth/verify` and `https://<app>/auth/recovery`.
3. **Authentication > Emails > SMTP Settings:** set up custom SMTP. Supabase's built-in mailer only sends to members of your Supabase team and allows very few emails an hour. Without SMTP, create accounts under **Authentication > Users > Add user** with **Auto Confirm User** ticked.

## 5. Add the variables and deploy

Add each variable to **Production** only, either in **Settings > Environment Variables** or with `npx.cmd vercel@latest env add <NAME> production`:

| Name | Value |
|---|---|
| `TRIPPLAN_DATABASE_URL` | `host=<pooler host> port=6543 dbname=postgres user=tripplan_app.<ref> password=<role password> sslmode=require` (port **6543**, transaction pooler; mark as sensitive) |
| `TRIPPLAN_SUPABASE_AUTH_URL` | `https://<ref>.supabase.co/auth/v1` |
| `TRIPPLAN_SUPABASE_PUBLIC_KEY` | `sb_publishable_...` |
| `TRIPPLAN_FRONTEND_ORIGIN` | `https://<app>` (lower case, no trailing slash) |
| `VITE_SUPABASE_URL` | `https://<ref>.supabase.co` |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_...` |

```powershell
npx.cmd vercel@latest --prod
```

The app works only at `<app>`. Vercel's per-deployment addresses and preview deployments are rejected. After changing a variable, deploy again.

## 6. Check the deployment

1. `https://<app>/api/health` returns `{"status":"ok"}`.
2. Sign up, open the email link **in the same browser**, create a trip and add a lodging photo.
3. **Share trip** gives a link containing `#key=`. It opens read-only in a private window.
4. Check that signing out really ends a session. TripPlan relies on Supabase Auth for this. Use a confirmed test account:

```powershell
$env:TRIPPLAN_SUPABASE_AUTH_URL = "https://<ref>.supabase.co/auth/v1"
$env:TRIPPLAN_SUPABASE_PUBLIC_KEY = "sb_publishable_..."
.\backend\.venv\Scripts\python.exe scripts\check_signout.py
```

Both lines must say `PASS`. A `FAIL` means a signed-out token still works; stop using the deployment and report it.

## Limits to know about

- **Free plan:** the project pauses after a week without use, has no automatic backups, and allows 500 MB of database. Photos are stored in the database.
- **Photos:** the browser shrinks large photos, to at most 3 MB for one photo or for all pictures in one workbook.
- **Open sign-up:** anyone who finds the address can create an account and trips, and TripPlan sets no rate or storage limit. To limit it to people you add, turn off **Allow new users to sign up** under **Authentication > Sign In / Providers**.
- **Deleting a user** in Supabase leaves that user's trips with no owner.
- **Sign out** ends the session in that browser only.
- **Undo:** delete the Vercel project and the Supabase project.
