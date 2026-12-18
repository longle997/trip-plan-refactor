# Phase 6 — Deployment

## Business outcome

Travelers can access the first version through its public Site URL, and the released service can persist and protect shared trips in the intended environment.

## Business requirements

- Publish the Site with anonymous visitor access so share-link collaborators do not need accounts.
- Connect the deployed service to its persistent D1 database and apply the reviewed schema.
- Confirm trip data remains unlisted and is returned only for a valid trip-specific link.
- Provide a production-ready public URL and a way to identify and respond to service failures.
- Release only after integration evidence confirms the first-version success and access criteria.

## Phase completion criteria

- The deployed site supports creating, reopening, editing, sharing, and rotating a trip link in production.
- Anonymous Site access works while trip contents remain protected by per-trip token validation.
- Release status, public URL, and recovery/rollback procedure are recorded.

## Tickets

- [P6-01 — Prepare the production environment and public access](P6-01-production-readiness.md)
- [P6-02 — Release the verified trip planner](P6-02-release.md)
- [P6-03 — Monitor and recover the deployed service](P6-03-operations-and-recovery.md)
