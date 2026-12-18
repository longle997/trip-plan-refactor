# TripPlan database summary

This document describes the database defined by the SQL migrations in [`migrations/`](migrations/), not a guarantee that they have been applied to a particular database. The application data lives in the private PostgreSQL schema `trip_plan`. Supabase owns the separate `auth.users` table. The current frontend uses browser-local demo storage until the backend integration is implemented.

## Relationship diagram

The diagram shows foreign-key relationships in the migrations. `||` means exactly one, `o|` means zero or one, and `o{` means zero or more. The same user can own multiple trips or be an editor or voter on multiple trips.

```mermaid
erDiagram
    AUTH_USERS ||--o{ TRIPS : owns
    AUTH_USERS ||--o{ TRIP_EDITORS : edits
    TRIPS ||--o{ TRIP_EDITORS : has
    TRIPS ||--o| VIEW_LINKS : has
    TRIPS ||--o{ ASSETS : contains
    TRIPS ||--o| TRIP_COVERS : has
    ASSETS ||--o{ TRIP_COVERS : used_as
    TRIPS ||--o{ DAYS : contains
    DAYS ||--o{ ACTIVITIES : contains
    TRIPS ||--o{ SECTIONS : contains
    SECTIONS ||--o{ CUSTOM_COLUMNS : defines
    SECTIONS ||--o{ CUSTOM_ROWS : contains
    TRIPS ||--o{ PEOPLE : lists
    TRIPS ||--o{ EXPENSES : records
    ASSETS o|--o{ EXPENSES : receipt_for
    TRIPS ||--o{ HOTELS : lists
    HOTELS ||--o{ HOTEL_PHOTOS : has
    ASSETS ||--o{ HOTEL_PHOTOS : used_as
    TRIPS ||--o{ HOTEL_VOTES : contains
    AUTH_USERS ||--o{ HOTEL_VOTES : casts
    HOTELS ||--o{ HOTEL_VOTES : receives
    TRIPS ||--o{ TRANSIT : contains
    TRIPS ||--o{ RENTAL_VEHICLES : contains
    TRIPS ||--o| FUNDS : has
    FUNDS ||--o{ FUND_ADDITIONS : receives
```

`AUTH_USERS` represents Supabase `auth.users`; the other diagram entities represent tables in `trip_plan`. Composite foreign keys also require an activity and its day, a custom row or column and its section, a receipt or cover and its asset, and a hotel vote/photo and its hotel or asset to belong to the same trip. Those trip-scoping columns are omitted from some diagram edges for readability.

The **`fund_balances` view** and **`storage_cleanup_queue` table** are not included as foreign-key entities in the diagram: the view derives its results from funds, additions, and expenses; the cleanup queue intentionally has no foreign key to a trip or asset so its records survive deletion.

## Tables

| Table | Purpose and important fields |
| --- | --- |
| `trips` | Trip ID, owner (`auth.users`), title, schedule mode, revision and timestamps. |
| `trip_editors` | Authenticated editors of each trip; the composite primary key prevents duplicate membership. |
| `view_links` | At most one current view-link token hash per trip, with its rotation timestamp. |
| `days` | Ordered trip days with optional dates. |
| `activities` | Ordered activities for a day: period, name, details, location, Maps URL, time, note and custom values. |
| `sections` | Ordered built-in and custom section identities and names. |
| `custom_columns` | Ordered section column definitions, types and selection choices. |
| `custom_rows` | Ordered rows belonging to custom sections and their JSON custom values. |
| `people` | Ordered traveler roster entries with name, phone and custom values. Roster entries are not login identities. |
| `expenses` | Ordered expenses in whole VND, including free-form payer, optional date, notes, receipt reference and custom values. |
| `hotels` | Ordered hotel options with name, location, phone and custom values. |
| `hotel_photos` | Ordered associations between hotels and image assets. |
| `hotel_votes` | A user's current hotel vote in a trip; `(trip_id, voter_id)` permits at most one. |
| `transit` | Plane or car plans, including departure date/time, optional arrival date/time, pickup, phone and custom values. |
| `rental_vehicles` | Rental business name, phone, location, pickup/return dates and custom values. |
| `funds` | At most one fund per trip and its original nonnegative VND amount. A trigger rejects changes to that amount. |
| `fund_additions` | Ordered, positive contributions to a trip fund. |
| `assets` | Image metadata and object-storage keys for covers, receipts and hotel photos; image bytes are stored separately. |
| `trip_covers` | The optional association between a trip and an image asset used as its cover. |
| `storage_cleanup_queue` | Durable queue of deleted asset object keys awaiting cleanup by a trusted worker. It survives deletion of the trip. |

## Important behavior

### Fund balance

`trip_plan.fund_balances` is a view, not a stored balance. For each initialized fund it calculates:

```text
current balance = original fund + all additions − all current expenses
```

The balance may be negative. Sums use PostgreSQL `numeric` to avoid `bigint` aggregate overflow. Individual amounts are whole VND within the JavaScript safe-integer limit. The backend must serialize aggregate values safely, prevent fund deletion and recreation from bypassing original-amount immutability, and authorize each operation.

### Ordering and custom fields

Days, activities, sections, rows, columns and other list records use zero-based `position` values. Their ordering uniqueness constraints are deferrable for transactional reordering. Custom values are JSON objects; the backend must validate them against the relevant column definitions and remove values when columns are deleted. JSON keys do not have database-enforced foreign keys to `custom_columns`.

### Files and deletion

`assets` stores metadata and a unique storage object key, not the image itself. When an asset record is deleted, a trigger adds its key to `storage_cleanup_queue`. A backend worker must delete the corresponding object from private storage, handle retries, and remove the queue entry only after cleanup succeeds. Object keys must never be reused. The migrations do not create the bucket or worker.

Trip-owned records generally cascade when a trip is deleted. Deleting a day cascades to its activities; deleting a hotel cascades to its photo associations and votes. Asset cleanup requires the backend to delete no-longer-referenced asset metadata; object storage and PostgreSQL do not share an atomic transaction.

### Access and revisions

- A trip has one owner. `trip_editors` references existing Supabase Auth users; `people` and expense payer names are separate from authenticated users.
- `view_links` stores a 32-byte SHA-256 token hash, not the token. The chosen design requires issuing a new link when the owner needs another one; issuing and validating tokens still require backend implementation.
- All tables have row-level security enabled. The `anon` and `authenticated` roles have no schema or table access. A trusted backend using an appropriate server-only role must enforce owner, editor, viewer and file-access rules. `service_role` bypasses RLS and must not be exposed to the frontend.
- `claim_trip_revision(trip_id, expected_revision)` checks and increments the trip revision. The backend must claim the revision, recheck authorization under the same trip lock, and perform related changes within one transaction. Every access-changing operation must use the same locking discipline.

## Integration status and references

These migrations have been smoke-tested on disposable PostgreSQL with minimal Supabase role and Auth stubs. Actual Supabase Auth, Storage, API integration and production deployment remain unverified. In particular, the current frontend demo can add an editor by email before that person has an Auth account, while `trip_editors` requires an existing user; the backend and UI must resolve that difference.

- [Database setup, security and deployment guide](README.md)
- [Main schema migration](migrations/20261205000000_tripplan_schema.sql)
- [Revision function migration](migrations/20261205000001_tripplan_revision.sql)
- [Phase 3 database requirements](../docs/superpowers/requirements/phase-03-database/README.md)

## Pending editor grants

The additive `20261206000000_pending_editors.sql` migration adds `pending_editors`, keyed by `(trip_id, email)`, to preserve invitations for people who have not signed up yet. The backend activates a pending grant only for a validated Supabase identity whose database email is confirmed and uniquely matches the invitation. The table is trip-scoped, uses RLS, and is not accessible to browser roles. This addition is not shown in the diagram above.
