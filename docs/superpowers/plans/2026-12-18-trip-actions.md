# Functional trip actions

The rewrite needs working controls for **sign-out**, **Share trip**, and
**Import Excel**. Build the smallest end-to-end slice that can be verified
without real trip data; do not copy the old implementation or deploy the demo.

## Acceptance checks

- P1: A local demo owner can sign in, access stored trips, and sign out. The API
  invalidates the server session and removes its HttpOnly cookie. An
  unauthenticated browser cannot open the trips list or perform an owner action.
  This is local demo identity only, not hosted sign-in/password recovery.
- P2: Owner can explicitly create or rotate a read-only share link. A separate
  unauthenticated browser follows it and sees the saved trip without write
  controls. Rotation invalidates the previous link. Store share-key digests, not
  plaintext keys. Links must stay on the demo app's origin and be tested locally.
- P3: Owner opens Import Excel, downloads an .xlsx template and uploads the
  itinerary worksheet. Validate before sending, show a preview and require
  confirmation. Append adds activities; Replace replaces activities only on
  the dates present in the workbook. Other dates must survive.
- P4: Invalid files or data do not mutate the trip. Owner-only validation runs
  on both app layers; writes are atomic. Workbook is parsed locally and only
  validated activities for existing trip dates go to the API.
- P5: Explain that this first import handles itinerary only. Do not accept a
  nonempty unsupported sheet and quietly discard it. Imported images, other
  seven sheets, and multi-user auth remain open parity work.
- P6: English and Vietnamese controls, fit on 1280×720 and 390×844; no changes
  to live production, the original repo, or the verified itinerary design.

## Independent implementation tracks

- API: local session, owner/viewer authorization, share links and atomic
  itinerary import, with unit and HTTP tests.
- App: sign-in/out, Share trip, read-only controls and routes.
- Excel feature: localized import dialog and independent worksheet parser tests.
- Integration: Playwright uses a real local API and disposable database,
  exercises both layouts with the same synthetic four-day data, checks that
  stale links and signed-out writes fail, saves screenshot evidence.

## Endpoint seam

- `GET|POST|DELETE /api/session` -> `{signedIn:boolean}`.
- `GET /api/trips/{id}` -> Trip plus `access: "owner" | "viewer"`.
  Viewer supplies `X-Trip-View-Key`; the front end reads the capability from
  the share URL on that trip only. List and mutations require a server session.
- `POST /api/trips/{id}/share-link` -> `{key:string}`; rotates the current key
  only when explicitly requested.
- `POST /api/trips/{id}/itinerary-import` takes
  `{mode:"append"|"replace",days:[{date,activities:[{title,time,location,notes}]}]}`,
  returns the updated owner Trip. Dates outside the current trip are rejected.
  Replace requires each targeted day to include `expectedActivityIds` from
  the preview. A mismatch within the write transaction returns 409 with no
  writes. Append omits this precondition.
