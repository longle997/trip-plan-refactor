# Phase 4 — Backend Implementation

## Business outcome

TripPlan persists and shares trips across devices while protecting trip contents and enforcing the current owner, editor and view-only link model.

## Scope and current status

Implement a Python/FastAPI API backed by the Supabase PostgreSQL schema and Supabase Auth. Phase 2 defines the current frontend behavior; Phase 3 defines persistence, revision checks, private assets and security boundaries. The old anonymous edit-link and last-write-wins requirements have been superseded by these current requirements.

The frontend adapter in `frontend/src/service.js` proposes `POST /trips`, `GET/PUT/DELETE /trips/{id}`, owner membership and view-link rotation, and signed-upload endpoints. Its `{trip, role}` shape, `Authorization`, `X-Trip-View-Key`, `If-Match`, and error handling must be reconciled with the backend. Demo IndexedDB data does not automatically move to the database.

## Business requirements

- Authenticated users create trips. Owners and registered editors can read and modify according to their roles; a valid share link grants viewing only.
- Persist all current trip sections, custom data, assets and fund accurately and atomically. Reject stale writes; poll authorized reads for collaboration.
- Store only view-token hashes and reissue/rotate when the raw link is unavailable. Owner/editor access is independent of the view token.
- Require server-side authorization and private storage protection; do not expose privileged keys to the frontend.
- Allow an owner to invite an email before sign-up; activate the grant after verified, confirmed-email sign-in. Define numeric serialization and file upload contracts during integration. Avoid claiming unsupported behavior complete.

## Phase completion criteria

- All Phase 2 user journeys work against the FastAPI service and Supabase database, including sharing, memberships, voting, fund, Excel replacement and private images.
- Automated integration checks cover authorization, cross-trip isolation, concurrency, data round trips, upload/cleanup and polling against a representative isolated stack.
- Actual deployment and data migration require separate authorization and verification.

## Tickets

- [P4-01 — Secure trip creation and access](P4-01-trip-access.md)
- [P4-02 — Support trip and section editing](P4-02-trip-content-operations.md)
- [P4-03 — Rotate view links and invalidate prior access](P4-03-link-rotation.md)
- [P4-04 — Synchronize collaborators and protect data](P4-04-collaboration-sync.md)
- [P4-05 — Email and password authentication](P4-05-password-authentication.md)
- [P4-06 — List trips for the signed-in user](P4-06-list-user-trips.md)
