# Trip actions checkpoint — 2026-12-18

Added working actions to the clean rewrite, without changing the original or
production app.

- **Sign out:** the local server revokes the demo session and clears its
  HttpOnly cookie. Signed-out access to owner requests is rejected. A user can
  sign in to the local demo from a bookmarked trip and reopen it. This is a
  credential-free loopback demo, not real account or Supabase authentication.
- **Share trip:** an explicit action creates a local read-only link; Copy link
  copies it. Anonymous links disclose only the itinerary and do not grant
  editing/import rights. Rotation invalidates the previous link for subsequent
  reads. An uncertain rotation removes the old link from the dialog. Local URLs
  are not public share URLs.
- **Import Excel:** downloads English or Vietnamese itinerary templates, parses
  a workbook in-browser, validates and previews included dates, shows removal
  counts for Replace, and requires confirmation. Rejects data in unsupported
  sections, malformed values and embedded media rather than discarding data.
  Append adds activities. Replace uses one transaction and only touches dates
  included in the workbook. If activities were added or removed on an included
  date after preview, Replace returns 409 and leaves every date unchanged; the
  dialog requires a reload before previewing again.
- **Verification:** 14 frontend unit tests, 18 backend unit/API tests, a
  production frontend build, and a synthetic browser scenario at 1280×720
  and 390×844. Playwright exercised actual template download and upload,
  invalid input, Append and Replace, 409 recovery, direct-trip sign-in,
  clipboard copy, viewer restrictions, rotation and server sign-out. The
  four-day trip creation, day navigation and reopen checks also passed.
- **Independent review:** checked local session boundaries, invalidation,
  share-link behavior, parser treatment of unsupported cells, and atomic
  import. Addressed direct-link sign-in recovery, uncertain rotation, workbook
  formula/error-cell rejection, and preview drift before final verification.
- **Still open:** full eight-sheet Excel parity, workbook image import,
  hosted authentication/PostgreSQL, editor permissions, media and remaining
  trip screens. Local database, screenshots and test payloads used synthetic
  data. No production access, deployment, or GitHub write.
