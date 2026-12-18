# Intent r1 — Mobile frontend responsiveness

## Problem and users
Travelers need to use TripPlan on mobile phones, but the current frontend has not been comprehensively verified across phone-sized screens and common touch journeys.

## Desired outcome
Verify that the frontend remains usable on representative phone viewports and that users can complete core journeys. Identify reproducible problems with concrete viewport, browser, steps and evidence, and address verified issues within the authorized frontend scope.

## Scope and boundaries
Cover the home page, sign-in, trip list, trip navigation, itinerary and wide tables, dialogs, fund and sharing controls, plus keyboard/touch usability and reasonable error states. Preserve existing functionality and user data. Use representative browser emulation and disclose that it is not a substitute for testing a physical phone. Do not make changes to real trips, access settings, production data or deployment as part of testing; use a disposable or demo fixture.

## Evidence and unknowns
- `docs/superpowers/requirements/phase-05-integration-test/P5-03-responsive-and-recovery.md` defines the relevant mobile and accessibility scenarios.
- `frontend/src/styles.css` contains responsive breakpoints at 740px and 450px and horizontal-scroll rules for wide tables. Actual usability at those sizes has not yet been demonstrated in this task.
- The computer-use browser host is unavailable in the current environment. Google Chrome is installed; whether an authorized automated browser test can run is unverified.
- Existing frontend changes and deployment-document changes are uncommitted and must be preserved.

## Assumptions and exclusions
Mobile browser emulation with representative narrow, common and larger phone sizes is the initial test target. Physical device, mobile OS, network and browser coverage remains unverified unless actually tested. No backend feature or production configuration changes are implied.

Checklist: user, problem, outcome, boundaries, source evidence and material unknowns are identified. READY for intent review.
