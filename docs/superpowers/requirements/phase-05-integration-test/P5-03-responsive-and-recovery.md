# P5-03 — Verify responsive behavior and failure recovery

**Phase:** Integration Test
**Sources:** P2-01–P2-05, P4-04
**Outcome:** Core journeys work on desktop and phone widths and failures do not silently lose data.

| ID | Scenario / action | Expected result |
|---|---|---|
| R-01 | Exercise home, authentication, trip list, create/open trip, itinerary, fund and sharing at desktop and phone widths. | Home uses available width; controls and main sections remain visible and usable. |
| R-02 | Scroll wide itinerary, people, expense, hotel, transit, rental and custom tables on a phone. | Tables scroll within the workspace and day context remains identifiable. |
| R-03 | Use keyboard only to navigate tabs, schedule controls, row actions and dialogs. | Focus is visible; dialogs receive and retain focus, Escape closes them, and focus returns to an appropriate control. |
| R-04 | Submit empty, invalid or out-of-range inputs, invalid Maps links and invalid import files. | Actionable Vietnamese validation appears; previously saved data is unchanged. |
| R-05 | Simulate unavailable API/Auth/Storage, lost connection and failed save/upload/rotation. | A clear error appears; failed work is not reported as saved and applicable prior data remains available; retry is possible. |
| R-06 | Open invalid, expired or rotated links and verification/recovery links. | Safe, understandable error or recovery instructions appear; no inaccessible content leaks. |
| R-07 | Cause a stale trip update or import while another session edits. | UI refreshes or reports conflict and preserves the committed data; no claim of last-write-wins. |
| R-08 | Exercise trip-list loading, empty state, failure and retry; switch or sign out accounts while a request is pending. | Correct state is shown and an older response cannot expose a previous user's list. |
| R-09 | Run core create/edit/share and image flows in demo mode; reopen in same browser and then a separate browser/origin. | Same-origin data persists locally; separate browser/origin does not imply shared persistence. |
| R-10 | Check focus and touch targets for compact fund edit icons, including long contribution lists and narrow screens. | Each control has an accessible name and is reachable without hover-only interaction. |

**Acceptance:** Record screen sizes, browser, device/emulation and evidence. Flag blocking accessibility, layout, failure-recovery and data-loss issues rather than inferring success from unit tests.
