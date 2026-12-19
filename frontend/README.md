# TripPlan frontend

Fresh React and TypeScript frontend built with Vite, Tailwind v4 and vendored shadcn/ui primitives. The original TripPlan provides the color palette, cover image and interaction reference; its application code and stylesheets were not copied.

## Run locally

Requires Node.js 24 and the separate local TripPlan API. From this folder:

- `npm ci`
- `npm test` runs the frontend unit tests.
- `npm run dev -- --host 127.0.0.1` starts the development site.
- `npm run build` type-checks and builds the site.
- `TRIPPLAN_API_TARGET=http://127.0.0.1:8000` configures the dev server proxy. Production hosting is outside this slice. The server-side API is local-only until authentication is implemented.

## Structure and boundaries

- `src/app/`: entry point, top-level route selection, and shared theme tokens.
- `src/features/trips/`: home, trip listing, create form and its validation.
- `src/features/itinerary/`: daily plan and activity editor; styles sit with individual components through Tailwind utilities.
- `src/shared/ui/`: reusable primitives and shell controls.
- `src/shared/lib/`: contract types, HTTP client, localized messages, dates and shared helpers.

Only the working first slice is exposed: the trip list, trip creation, day selection, activity creation/editing, and English/Vietnamese language preference. The illustrated home itinerary is labeled as a sample. Auth, invites, expense/fund, lodging, transport, favorites, custom sections, polls, Excel, uploads and production deployment are not part of this first slice.

The form tests were created before implementation (initial missing-module failure), then run against the implementation. Desktop and mobile browser integration is covered separately by the parent-project Playwright suite. See SHADCN.md for the official component blobs and local import adaptations.
