# Itinerary toolbar parity checkpoint

Based on main `c2b49a0e`. On desktop, Day Settings is with Add Day and Add Activity; Manage Columns sits beside the day and view controls, while Trip Settings and Excel are in the itinerary tools disclosure. Mobile keeps its action dock and full-size touch controls.

- Red regression on the prior layout: the desktop disclosure could not be located.
- Playwright passed on 1280×720 and 390×844 with a synthetic four-day trip and local PostgreSQL/Auth. Checked open/close with the keyboard, focus return, Excel and Trip Settings visibility, grouped/clock modes, Map behavior, Notes disclosure, mobile touch targets, and page overflow.
- In the measured desktop fixture the itinerary starts around y=441 px, down from y=489 px on the previous build, versus y=437 px in D03/D04. D03/D04 and M03/M04 were inspected side by side; row action affordances, some text and styling still differ.
- All 48 frontend tests passed; the production build succeeded. No backend code changed. This is not the full 106-reference audit, not release sign-off, and not a production deployment.
