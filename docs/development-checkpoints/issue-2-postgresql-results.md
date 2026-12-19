# Issue #2: PostgreSQL verification

**Scope:** Restore the previously delivered fresh rewrite to a branch off the cleared test repository, then substitute PostgreSQL for the demo backend's SQLite storage. Neither the original repository nor a production database was used for changes or tests. Existing SQLite files are not imported or modified.

| Acceptance check | Observed result |
| --- | --- |
| Versioned migrations and instructions | PostgreSQL 17.12 clean install, repeat apply, downgrade to v1 and reapply without losing a seeded trip, and destructive reset/reapply in an isolated test schema all passed. Startup rejects an unapplied schema. |
| Four-day itinerary survives service restart | Created a four-day trip with an activity per day, edited day four, stopped FastAPI and started a different process, then reopened the same trip and session. The response and edit were unchanged. |
| A stale write cannot overwrite a newer edit | Two simultaneous HTTP edits from one revision produced one 200 and one 409. A stale Excel Replace preview also received 409 and preserved the newer edit. A simulated later insert error rolled back the entire replacement. |
| Browser integration | Passed at 1280 × 720 desktop and 390 × 844 touch emulation. Both confirmed the four-day trip, the blocked stale edit with draft text intact, Excel Append/Replace and stale Replace recovery, read-only link rotation, and sign-out. |

Total: 21 backend tests against real disposable PostgreSQL 17.12, 14 frontend tests, frontend typecheck/build, and both browser profiles. Existing Vite client-directive and Starlette TestClient deprecation warnings were non-blocking. The browser run used local headless Chromium with synthetic data only.

Setup, downgrade, and data-loss warnings are in [the backend README](../../backend/README.md). The API remains a loopback-only demo. Supabase sign-in, production access controls, and production deployment are not in scope.
