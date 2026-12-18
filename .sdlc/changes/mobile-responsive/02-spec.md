# Spec — Mobile frontend responsiveness

> Revision: r1 · Source: user request, approved Intent r1 and P5-03 · Status: awaiting owner acceptance

## Outcome
Travelers can use the existing TripPlan frontend on representative phone-sized screens. Responsive issues are reproduced and addressed, with actual test coverage and limitations reported.

## Acceptance criteria

| **ID** | **Scenario and required behavior** | **Source and basis** |
|---|---|---|
| **AC-01** | **Given** a phone-sized viewport<br>**When** a traveler opens the home page, sign-in dialog and trip list<br>**Then** text and controls are visible, usable and not unintentionally clipped or overlapped. | **OWNER_ACCEPTED** — Intent r1; **SOURCE_BACKED** — P5-03 R-01, R-08 |
| **AC-02** | **Given** a trip on a phone-sized viewport<br>**When** a traveler navigates between itinerary, members, expenses, hotels and transit<br>**Then** section navigation and each section's core content and actions remain reachable. | **OWNER_ACCEPTED** — Intent r1; **SOURCE_BACKED** — P5-03 R-01 |
| **AC-03** | **Given** a table wider than the phone viewport<br>**When** a traveler scrolls horizontally<br>**Then** its content and actions remain reachable within the workspace and day context remains identifiable. | **SOURCE_BACKED** — P5-03 R-02 |
| **AC-04** | **Given** a phone-sized viewport<br>**When** a traveler opens creation, editing, sharing or fund dialogs<br>**Then** the dialog and its actions fit or scroll within the screen and can be operated without hover-only controls. | **OWNER_ACCEPTED** — Intent r1; **SOURCE_BACKED** — P5-03 R-01, R-10 |
| **AC-05** | **Given** a keyboard user or touch-oriented phone viewport<br>**When** core controls are used<br>**Then** interactive controls have accessible names, keyboard focus remains visible, dialogs manage focus and controls are reachable without hover. | **SOURCE_BACKED** — P5-03 R-03, R-10 |
| **AC-06** | **Given** ordinary invalid input or a failed request<br>**When** a mobile user encounters an error in a tested core flow<br>**Then** feedback remains visible and reachable and the interface does not present a failed save as successful. | **SOURCE_BACKED** — P5-03 R-04, R-05 |
| **AC-07** | **Given** the responsive verification<br>**When** results are reported<br>**Then** each tested viewport, browser, journey, observed outcome, reproducible defect and unresolved limitation is recorded; emulation is not presented as a physical-device test. | **OWNER_ACCEPTED** — Intent r1; **SOURCE_BACKED** — P5-03 acceptance |
| **AC-08** | **Given** responsive fixes<br>**When** the existing frontend regression checks run<br>**Then** existing functionality and data are preserved and no change is made to actual user trips or production data during testing. | **OWNER_ACCEPTED** — Intent r1 and project instructions |

## Verification examples

| AC | Example to verify | Expected evidence |
|---|---|---|
| AC-01–06 | Exercise representative narrow and common phone widths (for example 320, 375, 390 and 430 CSS pixels), and a landscape viewport where feasible. | Actual browser observations or tests with viewport dimensions and outcomes. |
| AC-02–04 | Exercise a disposable/demo trip, including horizontally scrolling a wide table and opening fund/share dialogs. | Test result, screenshots or reproducible evidence without user data or credentials. |
| AC-05–08 | Check keyboard/focus and an invalid-input or failed-request state; run appropriate frontend tests and build. | Actual results and explicit NOT RUN status for unavailable flows or environments. |

## Scope

| In scope | Out of scope |
|---|---|
| Responsive verification and fixes to confirmed frontend issues, with safe demo/disposable fixtures and preserved existing changes. | Production deployment, changes to real trips or access rights, backend feature work, and claims of physical-device testing without such evidence. |

## Decisions needed

None. Viewport examples are representative coverage targets, not a claim of device coverage.

Checklist: criteria have stable IDs, sources and observable outcomes; scope and evidence limitations are explicit. READY for owner review.
