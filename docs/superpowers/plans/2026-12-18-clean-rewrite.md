# TripPlan clean rewrite

## Accepted direction

Recreate the original TripPlan design and user flows from fresh implementation in the test project, without copying its React modules or stylesheet. Original imagery is a visual asset, not legacy implementation. Use React / TypeScript, Tailwind and shadcn/ui. Keep dictionary keys and labels out of UI logic; support Vietnamese and English from the first slice. FastAPI separates endpoints, services, repositories, models and common utilities. No app-level feature styling in global CSS. Shared design tokens and the Tailwind entry point may be global.

No original repository changes, production database access, destructive database migrations, or deployment. The new implementation does not need to retain old internal code or endpoint shapes. So that real trip data is not put at risk, production migration and deploying a new storage model are not part of the first milestone.

## Milestone 1: working trip lifecycle

| ID | Acceptance criterion | Proof |
| --- | --- | --- |
| T1 | Home lists existing trips. A new trip with a title and inclusive start/end range can be created from the actual form. | Component checks and desktop/mobile browser tests against FastAPI. |
| T2 | A four-day trip renders four ordered dates, with per-day selection. On each date, save an activity; edit one. Required titles and invalid dates reject without mutation. | FastAPI service/HTTP tests and real browser assertions. |
| T3 | Reload keeps dates and activities. A second browser session can reopen stored data in local development. | Integration assertions and repository durability tests (local demo only). |
| T4 | English and Vietnamese can be selected and restored across reload; date input storage remains ISO. | Dictionary/date unit checks and actual browser language switch. |
| T5 | CSS ownership is by feature/component; use official shadcn primitives; no imported legacy stylesheet. Desktop and mobile are navigable and the rendered look recalls the original app. | Browser screenshots, page-width checks and visual review; not a promise of pixel-identical output. |

First implementation has loopback development only. If a SQLite repository is used for milestone 1, document it as temporary. Release must use an authenticated authorization model and production-ready PostgreSQL; never publish the development server as an Internet-accessible service.

## Contract between UI and API

- `GET /api/health`: `{status:"ok"}`.
- `GET /api/trips`: array of summaries with `id,title,startDate,endDate`.
- `POST /api/trips`: `{title,startDate,endDate}` → 201 trip. `GET /api/trips/{id}` returns that trip.
- Trip fields add `days:[{date,activities:[{id,title,time,location,notes}]}]`.
- `POST /api/trips/{id}/days/{date}/activities`: `{title,time,location,notes}` → 201 activity. `PUT` at that URL with `/{activityId}` updates the activity.
- Dates use YYYY-MM-DD, time HH:MM, empty optional inputs represented as empty strings. Range is inclusive, at most 366 calendar dates. Invalid input returns 422; unknown trip/day/activity returns 404. All app calls use the same-origin Vite proxy in development.

## Implementation order

1. Write failing service, HTTP and frontend tests; implement the backend repository and trip/itinerary features independently against this contract.
2. Start both services with a new database, run a shared browser scenario at desktop 1280×720 and touch-emulated mobile 390×844. Save evidence and report gaps.
3. Bring the remaining behavior over in testable slices: authorization/Supabase and PostgreSQL; member management and share links; lodging, transport and rentals; Favorites and custom sections; expenses, split rules and settlement; voting; Excel import and private attachments; existing editing, search, map and responsive edge flows. Handle staged database upgrades, not destructive live replacements.
4. Compare screen-by-screen to the original on the populated synthetic four-day trip, run unit and integration suites, and create the report/screenshots. “Started” or “first milestone passed” does not mean feature parity. Only publish tested work to the test GitHub repository when the appropriate delivery stage is agreed; the original stays untouched.

## Plan authority

Existing user approval and the explicit request “start the rewrite” cover implementation in a clean local workspace. This plan narrows the first milestone; it does not remove any accepted release features.
