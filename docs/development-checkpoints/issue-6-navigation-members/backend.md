# Backend checkpoint

- PostgreSQL migration 0009 adds stable trip member rows and section preferences. A downgrade refuses to discard saved roster data or preferences.
- Member create, edit and confirmed removal and section order/visibility use the existing trip lock, role check, and revision. Section settings do not change itinerary rows. View-link readers get roster names without phone numbers.
- Both initial missing-route acceptance checks now pass. Added coverage for stale member edits, anonymous contact redaction and write rejection, and invalid navigation settings.
- Disposable PostgreSQL 17 regression: 45 passed and 1 skipped (live Auth/restart fixture not configured in this run). A separate migration run passed all 4 cases, including the new downgrade guard not counted in that regression total.
- Pending: bilingual responsive navigation and roster UI, dedicated authenticated editor verification, live Auth regression, desktop/mobile browser screenshots and independent review. This is not a completion report. No production data or deployment.
