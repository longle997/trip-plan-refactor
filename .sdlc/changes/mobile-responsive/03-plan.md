# Implementation Plan — Mobile frontend responsiveness

> Revision: r1 · Spec: 02-spec.md r1 · Status: awaiting approval

## Summary

| **Item** | **Decision** |
|---|---|
| **Outcome** | Verify the approved phone journeys, repair confirmed frontend layout defects and report concrete browser/viewport evidence. |
| **Approach** | Exercise the actual UI with representative phone viewports and safe demo/disposable fixtures, then apply narrowly scoped fixes and rerun relevant checks. |
| **Scope** | `frontend/` and the canonical task record. Preserve all existing uncommitted changes and real user data. |
| **Delivery** | Test-tool readiness → responsive journey checks → issue-specific fixes and regression checks → independent review. |

## Implementation tasks

| **Task** | **Action / outcome** | **File operation and path** | **Specific responsibility** | **ACs** | **Blocked by** |
|---|---|---|---|---|---|
| **T1** | Establish safe browser test setup | **INSPECT** `frontend/package.json`, `frontend/src/service.js`, `frontend/src/sample.js` | Check available browser automation and start an isolated demo/test instance without using the user's authenticated profile or existing trips; select 320, 375, 390, 430px and landscape where supported. | **AC-01–08** | None; browser host availability is currently unverified/unavailable |
| **T1** | Record actual observations | **CREATE** `.sdlc/changes/mobile-responsive/04-implementation.md` | Record viewport/browser, test actions, pass/fail/blocked outcomes, reproducible issues and evidence locations. Do not save credentials or private data. | **AC-07**, **AC-08** | T1 test execution |
| **T2** | Repair confirmed responsive defects | **UPDATE** `frontend/src/styles.css` if evidence requires | Correct only reproduced layout, scrolling, focus or touch issues; retain desktop and established behavior. | **AC-01–06**, **AC-08** | T1 reproduction |
| **T2** | Repair confirmed component issues | **UPDATE** `frontend/src/main.jsx`, `frontend/src/ui.jsx`, `frontend/src/Fund.jsx`, `frontend/src/Sections.jsx`, or `frontend/src/Itinerary.jsx` only if implicated | Correct specific observed interactions or accessibility issues, preserving existing state, access controls and user changes. | **AC-01–06**, **AC-08** | T1 reproduction |
| **T3** | Prevent meaningful regressions | **CREATE/UPDATE** `UNKNOWN — locate the appropriate existing frontend test seam after reproduction` | Add or update focused automated tests when a meaningful seam exists; do not assert implementation-only details as a substitute for phone behavior. | **AC-01–06**, **AC-08** | T1 reproduction and T2 fix |
| **T4** | Verify and review | **INSPECT** `frontend/` integrated snapshot | Re-run responsive scenarios, `npm test` and `npm run build`; capture the exact diff and request independent review after the Extended implementation approval. | **AC-01–08** | T1–T3 |

## Design decision

Use the existing demo/sample mode in an isolated browser origin/profile for layout and interaction checks; it avoids changes to actual trips. If the available browser cannot exercise real UI interactions, report those cases as **NOT RUN** rather than treating CSS inspection or unit tests as mobile proof. Real Auth/backend and physical phone checks remain separate unless a safe disposable setup and suitable device are available.

## Verification

| **AC / task** | **Test seam** | **Expected evidence** |
|---|---|---|
| **AC-01–04 / T1–T3** | Actual browser at representative phone widths; navigation, table scroll and dialogs | Recorded outcome and viewport for each tested journey; screenshot or reproducible failure and fix evidence. |
| **AC-05–06 / T1–T3** | Keyboard/focus and reachable error-state checks | Evidence for tested interactions; unavailable scenarios marked NOT RUN. |
| **AC-07–08 / T1, T4** | Task record and `npm test` / `npm run build` | Actual commands and results, browser/tool limitations, and no writes to existing trip data. |

**Integration checks:** Verify the demo-mode journey at phone sizes and one desktop-width regression where browser control is available. Test real integrated flows only against disposable data; do not claim physical-device or cross-device coverage from emulation.

## Risks and boundaries

| **Risk / dependency** | **Impact** | **Mitigation or decision** |
|---|---|---|
| Browser-control host currently unavailable; browser automation package not present in `frontend/node_modules` | Actual UI testing may be blocked despite Chrome being installed. | Recheck available supported browser control; use an authorized test seam if available. Record the gap instead of inventing results. |
| Current repository has uncommitted frontend and documentation work | Reverts or broad formatting could overwrite user work. | Inspect and integrate with live files; never reset or revert unrelated changes. |
| Testing against user's signed-in trip | Editing fixtures could change real data. | Use isolated demo/disposable data and profile; no changes to existing database or access. |

**Included roots:** `/home/long/trip_plan/trip-plan` (`frontend/` and the canonical task record).
**Excluded / read-only roots:** other roots and existing trip databases.
**Separate authorization:** deployment, production changes, persistent external-service writes, or privileged installation if required by the host.

## Handoff

**READY** — owner reviews Plan r1 before implementation/testing under the Extended workflow. Tool availability and exact issue-specific files remain to be confirmed during execution; any material scope change returns to the coordinator.
