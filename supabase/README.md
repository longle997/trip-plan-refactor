# TripPlan Supabase database

These migrations prepare a **backend-only PostgreSQL schema**. The FastAPI service and React adapter are in this repository; see the [backend setup](../backend/README.md) for connecting them. Review and test in a disposable Supabase project before considering deployment.

## Files and order

1. `migrations/20261205000000_tripplan_schema.sql` creates the `trip_plan` schema, trip content and access records, asset metadata, a durable Storage cleanup queue, and a derived fund-balance view.
2. `migrations/20261205000001_tripplan_revision.sql` creates a revision-claim function for backend transactions.
3. `migrations/20261206000000_pending_editors.sql` creates pending editor grants for verified email sign-in.
4. `migrations/20261206000001_global_admins.sql` creates the server-managed global administrator registry.
5. `migrations/20261206000002_edit_fund.sql` allows corrections to the initial fund amount.
6. `migrations/20261206000003_fund_addition_date.sql` adds nullable dates to fund additions, leaving existing dates unknown.
7. `migrations/20261206000004_transit_name.sql` adds an optional name for transport entries.
8. `migrations/20261208000000_transit_arrival_date.sql` adds an optional arrival date to transport entries.
8. `tests/schema_integrity.sql` is a rollback-only smoke test intended for an **isolated disposable database**; it inserts test `auth.users` rows. It is not a migration or production test.

The migrations expect Supabase's `auth.users`, `anon`, `authenticated`, and `service_role`, and PostgreSQL's `gen_random_uuid()`. Tables use UUID identities and zero-based positions; `(trip_id, position)` and equivalent order constraints are deferrable, so the backend can reorder rows in a transaction using `SET CONSTRAINTS ... DEFERRED`. Nullable dates and times represent missing frontend values. `custom_values` holds a JSON object keyed by custom-column ID; the backend must validate keys, column types, options, and Maps URLs, and remove values when a column is removed.

## Security boundary

- The schema is **not intended to be exposed** through Supabase's Data API. `anon` and `authenticated` have no schema or table grants; all tables have RLS enabled with no browser policies. The private backend must authenticate and authorize every operation. Do not add `trip_plan` to exposed schemas or give browser roles direct access without designing and testing a separate policy model.
- `service_role` can access data and bypasses RLS. Keep service credentials exclusively on a trusted server. Backend checks must distinguish the owner, authenticated editors, and holders of view-only links. The schema does not itself implement authentication, membership management, token verification, voting authorization, owner-only deletion, or authorization for storage objects.
- `view_links.token_sha256` accepts a 32-byte hash, not a raw token. The backend issues and validates the raw token, storing only its hash. When the raw token is unavailable, reissuing a link invalidates the previous one.
- `assets` contains metadata and object keys, not image bytes. Provision a **private** storage bucket separately and implement server-authorized upload, reading/signing, expiration, and cleanup; these SQL files do not configure Storage policies or object deletion. Use verified trip access for view-link image delivery. Never place secrets in object keys.

## Transactions and consistency

For each mutation, the trusted backend must first establish the request identity, then in the **same database transaction** call `trip_plan.claim_trip_revision(trip_id, expected_revision)` to lock the trip, recheck its current authorization and membership under that lock, and apply all associated writes. Roll back the claim if authorization fails. All writes including membership changes and view-link rotations must take this same trip lock before changing access state, so a revocation cannot race an authorized mutation. The function updates/locks the trip row only if the revision matches, increments it, and raises `P0001` otherwise. Roll back the entire transaction on any failure. A single statement without the related writes in the same transaction does not provide atomic replacement. Owner-only delete, membership changes, link rotation, file lifecycle, and each vote also require appropriate authorization and concurrency handling.

For a confirmed Excel import, replace days/activities, people, expenses, hotels/votes/photos, transit, and rented vehicles atomically; preserve trip/owner/members/link, cover, custom sections and their rows, column definitions, and fund. Drop old standard rows' custom values and asset associations. When assets are no longer referenced, delete their metadata in the transaction: the trigger records each object key in `storage_cleanup_queue`, which survives trip deletion. A trusted, retryable worker must delete the private Storage object and remove the queue item only after successful deletion; reconcile abandoned uploads separately. Object keys must never be reused, to prevent a delayed cleanup deleting a newer upload. SQL transactions cannot atomically remove Storage objects. Removing Expenses likewise preserves the fund.

Individual VND amounts are positive safe integers up to `9007199254740991` (fund initial may be zero). `fund_balances` calculates `numeric` sums to avoid bigint aggregate overflow and permits negative balances. A future aggregate API should encode totals as decimal strings; the frontend currently computes them using `BigInt`. Authorized editors may correct the initial amount and existing additions; existing fund records cannot be deleted or reordered through trip edits. Apply the fund-edit migration before deploying the corresponding backend.

## Local validation and deployment procedure

1. Use a disposable local Supabase stack and install/configure the [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) independently. Initialize its configuration if the repository does not already have one; do not overwrite existing configuration.
2. Apply all versioned files in order to the disposable database, using the [Supabase migration workflow](https://supabase.com/docs/guides/local-development/database-migrations). Apply all pending migrations, including the fund-edit, fund-date and transit-name migrations, before deploying the corresponding backend. For an existing local stack, check its migration history and apply only missing migrations with the CLI's local migration-up command; do not replay the earlier files over an existing schema. Run `tests/schema_integrity.sql` only against an isolated database after migrations. Supabase's local reset recreates the local database and destroys its contents; use it only when that is intended.
3. Before any real deployment, reconcile the files with the target project's existing schema and migration history, test RLS/privileges, authentication, vote identity, concurrent writes, imports, token rotation, storage access and cleanup on a disposable Supabase environment, and obtain deployment authorization. For a new project, Supabase's documented linked migration flow uses `supabase link` and `supabase db push`; never use a remote reset on a project with data.
4. Verify the server API and frontend adapter against the target environment, and plan backups/recovery. These files do not migrate existing IndexedDB data.

## Local evidence and limits

The migration and smoke test were run against a disposable PostgreSQL 16 container with minimal Supabase-role and `auth.users` stubs. This proves the checked SQL paths on PostgreSQL only; it does **not** verify Supabase CLI deployment, real Supabase Auth/Storage, PostgREST exposure, concurrent integration behavior, or production security. No SQL has been applied to a remote database.
