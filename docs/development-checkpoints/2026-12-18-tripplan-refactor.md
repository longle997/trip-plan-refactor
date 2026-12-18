# TripPlan refactor pilot

Base: `4994b3cfb61ea5823abe275d784aa6d6ab9ca155` (original repository). Destination: `longle997/trip-plan-refactor` only.

## Scope and delivery plan

1. Extract shared frontend controls and responsive actions, then migrate Expenses/Settlement and the matching Itinerary actions. Preserve TripPlan's visual identity and existing React/Vite service contract.
2. Separate FastAPI routes and trip validation/persistence responsibilities while preserving API behavior, authorization, revisions, and transaction boundaries.
3. Validate baseline and final unit suites, clean migrations, and the real browser → Vite proxy → FastAPI → disposable PostgreSQL path at desktop and mobile sizes. Auth can use a loopback fixture; do not use the real shared trip, production credentials, or production database.
4. Review evidence, publish only to the new repository, and record the tested scope and any limits.

## Implemented

- The frontend pilot copies the relevant shadcn primitives locally and loads
  Tailwind utilities without Preflight. Expenses/Settlement and Itinerary
  share action placement. Long mobile tab labels wrap; toasts no longer
  cover the bottom navigation in those views.
- FastAPI keeps the ASGI entry point and API contract. Routes, request
  dependencies, trip validation, section persistence, and snapshot mapping
  are separate. TripStore remains responsible for transaction, lock, and
  revision ownership. No database migration was added.
- The Excel drawing test now generates synthetic input instead of depending
  on an unavailable private workbook.

## Verified

- PostgreSQL 16: all 15 existing migrations and the schema smoke test passed
  in a disposable database. All 82 backend tests passed with no skips.
  The sorted OpenAPI documents from base and refactor were identical.
- The Playwright integration script passed at 1280 × 720 desktop and
  390 × 844 touch emulation: create a trip, add a member, add a timed expense
  and contribution, and reload persisted values. This used real Vite, FastAPI
  and PostgreSQL, but a loopback Auth fixture, not live Supabase Auth or
  Storage. No physical phone was tested.
- Before the frontend fix the integration regression failed because desktop
  Settlement actions stacked. On the refactored version they align; the
  mobile dock clears the tabs and both buttons are at least 44 CSS px tall.
- Production and the original repository were not modified.
- All 125 frontend tests passed with no skips, including Chromium browser
  checks. Vite production build and `git diff --check` passed.
