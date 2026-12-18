# Phase 3 — Database Design and Implementation

## Business outcome

Trip contents persist centrally so authorized travelers see the same plan across browsers, devices, and sessions. A share link grants view-only access; the trip owner manages editor membership separately.

## Scope and current status

These are **database requirements**, not a claim that the shared database or its integration is implemented. The current frontend defaults to browser-local IndexedDB, and the HTTP/Supabase adapter, database schema, and backend contracts remain to be agreed and verified. See the [frontend requirements](../phase-02-frontend-implementation/README.md) and [frontend integration notes](../../../../frontend/README.md).

## Business requirements

- Persist trip identity, owner, authenticated editor membership, view-link access state, revision, and ordered content without exposing one trip's data through another.
- Preserve itinerary days and activities; built-in and custom sections, columns and values; roster entries; whole-VND expenses and receipts; hotels, photos and votes; transit plans and rented vehicles; the trip cover; and the shared fund.
- Treat roster members and free-form expense payers separately from authenticated account identities. Persist hotel votes against authenticated users and enforce one current hotel vote per user per trip.
- Preserve the fund and its ordered additions while allowing authorized amount corrections; calculate its current balance from all current expenses, allowing negative balances. Do not apply expenses twice.
- Support a confirmed Excel import as a revision-checked atomic replacement of the relevant standard-section data while retaining trip identity, access, custom sections, and fund.
- Protect share credentials, ensure an owner can manage the active view link through a reconciled secure design, and support rotation without changing trip contents.
- Keep recent links and display preferences as browser convenience data, not canonical trip storage. Store image content and metadata using an agreed secure storage design.

## Phase completion criteria

- The data model and migrations round-trip all current frontend-supported fields and ordering, including optional values and older trips with no fund or cover.
- Authorization boundaries, link rotation, object access, and owner-only deletion are enforceable and tested in the integrated system; schema constraints alone are not a substitute for authorization.
- Revision-checked saves and replacement operations preserve concurrent changes or reject stale writes; failure does not leave partial trip state.
- Migration and integration tests demonstrate persistence, isolation, data integrity, attachment lifecycle, and access behavior in a supported deployment environment.
- The remaining storage-lifecycle, numeric-range, and API compatibility decisions in the tickets have been resolved before implementation is considered complete.

## Tickets

- [P3-01 — Define the persistent trip information model](P3-01-trip-data-model.md)
- [P3-02 — Implement durable storage and access-token records](P3-02-durable-storage-and-token-records.md)

## Coordination with later phases

The existing Phase 4 access and rotation documents still describe anonymous edit links. They require a separate update to match the owner/editor and view-link behavior above before backend implementation; this Phase 3 update does not change those files or establish an API contract.
