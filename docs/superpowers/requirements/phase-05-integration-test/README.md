# Phase 5 — Integration Test

## Outcome and scope

Verify the current React frontend, FastAPI API, Supabase Auth, PostgreSQL and private Storage together. The cases below are a **test inventory, not evidence that tests have passed**. Requirements marked proposed in Phase 02 or Phase 04 remain test targets; record an implementation gap rather than treating a requirement as delivered. The current source and user-approved decisions take precedence over stale descriptions of anonymous editing or last-write-wins.

## Environment and evidence

- Use a dedicated disposable Supabase project or local stack with **all current migrations applied**, email confirmation enabled, a private test bucket, backend and frontend configured to use it, and an isolated mailbox. Never reset a database containing user data. Do not use production credentials, real personal data or the documented default administrator password as a production secret.
- Prepare distinct verified owner, editor and unrelated users; an unverified/pending invitee; a guest browser; and an approved test administrator if testing admin behavior. Use at least two independent browser sessions, two trips and sample images/workbooks. Never include access tokens, passwords, view keys or private image contents in test reports.
- Exercise integrated mode against the real services. Run demo-mode cases separately: IndexedDB and attachments are local to one browser and origin; demo is not evidence of cross-device behavior.
- For every case record ID, build/commit and migration versions, environment, actor/session, result (PASS / FAIL / BLOCKED / NOT RUN), observed versus expected behavior and a safe evidence reference. Include logs/screenshots only after removing secrets and personal information. Record automated command results separately from actual browser and external-service results.
- Include positive, negative, reload/return, cross-user and failure-path checks. Run tests in a controlled environment; only create, mutate or delete disposable fixtures.

## Coverage map

| Source requirements | Phase 05 cases |
|---|---|
| P2-01, P2-02, P2-03 | [P5-01](P5-01-trip-journeys.md): home, itinerary, sections, fund, images and import |
| P2-04, P4-01, P4-03, P4-04 | [P5-02](P5-02-collaboration-and-access.md): permissions, links, revision and collaboration |
| P2-04 | [P5-03](P5-03-responsive-and-recovery.md): phone, keyboard, failures and demo isolation |
| P4-05, P2-05, P4-06 | [P5-04](P5-04-authentication-and-trip-list.md): authentication, invitation, admin and trip list |
| P4-02 | [P5-01](P5-01-trip-journeys.md) and [P5-05](P5-05-storage-and-data-integrity.md): persistence, validation, assets and transactional integrity |

## Completion criteria

All applicable cases have evidence, including real Auth, database and Storage behavior and independent sessions; blocked or failing cases are documented as release blockers or explicitly accepted exceptions. Never infer production readiness from mocks, successful compilation, or this inventory. Deployment, data migration and production testing require separate authorization.

## Tickets

- [P5-01 — Creation and trip-planning journeys](P5-01-trip-journeys.md)
- [P5-02 — Collaboration and access](P5-02-collaboration-and-access.md)
- [P5-03 — Responsive behavior and recovery](P5-03-responsive-and-recovery.md)
- [P5-04 — Authentication and trip list](P5-04-authentication-and-trip-list.md)
- [P5-05 — Storage and data integrity](P5-05-storage-and-data-integrity.md)
