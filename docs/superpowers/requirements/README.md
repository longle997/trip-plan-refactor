# Trip Planner Business Requirements

This folder turns the [Trip Planner Design](../specs/2026-12-03-trip-planner-design.md) into six delivery phases and independently reviewable tickets. The phase names follow the requested sequence. Requirements and acceptance criteria are written in terms of traveler and business outcomes; implementation choices stay in the design spec unless they affect an expected outcome.

## Phases

| Phase | Business outcome | Tickets |
| --- | --- | --- |
| [Phase 1 — UI Design](phase-01-ui-design/README.md) | An agreed, usable design for the trip-planning experience | P1-01–P1-03 |
| [Phase 2 — Front-end Implementation](phase-02-frontend-implementation/README.md) | Travelers can use the designed experience in a browser | P2-01–P2-04 |
| [Phase 3 — Database Design and Implementation](phase-03-database/README.md) | Trip information has a durable, shared, trip-scoped home | P3-01–P3-02 |
| [Phase 4 — Backend Implementation](phase-04-backend-implementation/README.md) | Shared trip actions are validated and persisted consistently | P4-01–P4-04 |
| [Phase 5 — Integration Test](phase-05-integration-test/README.md) | Complete traveler journeys work across browsers, including access controls | P5-01–P5-03 |
| [Phase 6 — Deployment](phase-06-deployment/README.md) | The first version is available to travelers through a reliable public site | P6-01–P6-03 |

## Scope and interpretation

- The first version supports a shared itinerary, editable sections, anonymous bearer-link collaboration, and browser convenience data.
- A valid trip link grants equal read and edit access to every section. Rotating it invalidates the previous link.
- Expenses record amounts and show totals by currency; they do not divide costs or calculate balances.
- Locations are ordinary Google Maps links. There are no embedded maps or Maps API calls.
- There are no traveler accounts, AI planning, reservations, offline editing, or edit history.
- The source design's decisions left to the builder remain open implementation details unless a ticket below makes an explicit user-visible requirement. The expense payer is a free-form name; this folder does not impose an account or participant lookup.

## Requirement review notes

The source spec is coherent for first-version planning. These behavioral details should be settled in the owning phase or ticket before implementation is considered complete: what happens to a day when its date is removed; how row and column reordering behaves on touch screens; whether visitors can change trip-wide schedule style after creation; and which currency codes/symbols are offered. Tickets preserve the stated outcomes without silently choosing those policies.
