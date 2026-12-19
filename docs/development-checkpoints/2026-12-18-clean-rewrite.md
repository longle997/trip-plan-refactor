# TripPlan clean rewrite checkpoint — 2026-12-18

**First working milestone: local trip list, date-range creation and itinerary.**
The rest of the rewrite is not complete.

- New React/TypeScript app uses Tailwind and official shadcn/ui components with a
  35-line global theme/entry stylesheet. The original cover image is reused as
  an asset; no original stylesheet or TripPlan implementation is carried over.
  The forest palette, mountain cover, desktop sidebar and mobile itinerary
  cards deliberately reference the original design.
- English and Vietnamese are implemented for this milestone. The first language
  follows the browser, and a chosen language persists locally. User-entered
  trip content is not automatically translated.
- Built a new FastAPI backend split into endpoints, services, repositories,
  models and calendar utilities. This milestone uses disposable SQLite and is
  bound to loopback only. It must not be deployed as an unauthenticated app.
- Frontend: 4/4 tests passed and TypeScript/Vite production build succeeded.
  Backend: 8/8 tests passed, including invalid requests and durable reopening.
  Bundler warnings about vendor client directives and a test-client dependency
  deprecation are nonfatal.
- Browser: real Vite → FastAPI → SQLite at 1280×720 desktop and 390×844 touch
  Chromium. Created a four-day trip and saved one activity on each day, edited
  the last activity, and verified persisted data after reload. Switched to
  Vietnamese and verified it persisted. A second browser context reopened the trip
  and rechecked all four activities and the edited notes. The same runs verified
  that edit focus returns to the row and that language selection works in-page
  when browser storage is disabled. Checked no page-wide overflow or page JS errors in the
  exercised states. This is not a full-feature or pixel-parity test.
- Next release work: authentication and production-ready PostgreSQL,
  stale-edit protection and collaboration, then the remaining feature parity
  checklist. No remote writes or production access; the original repo is
  unchanged. Earlier refactor test counts do not apply to this implementation.

- Review: independent backend and frontend reviewers inspected the new source.
  Reviewer findings on modal focus and disabled browser storage were tested and
  addressed in this milestone; long-trip mobile day navigation still needs
  parity verification.
