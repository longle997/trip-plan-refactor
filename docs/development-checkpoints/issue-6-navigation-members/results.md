# Issue #6 · Trip workspace navigation and roster

- One ordered, persisted section list drives the desktop sidebar and the mobile dock. Navigation uses deep links, browser history, a fallback when the requested section is hidden, and focus/scroll to the newly selected panel. Hiding a section does not delete its data.
- Members have stable IDs and are displayed in a desktop table and mobile cards. Editors can add, edit and confirm removal. Viewers can read roster names without seeing phone numbers or edit actions. Roster entries don't grant accounts or permissions.
- English and Vietnamese cover navigation, member editing, section settings, empty and access states. Upcoming feature sections are not shown as placeholder buttons.
- Independent review found no backend blocker and identified panel focus and scroll as a navigation accessibility gap; the workspace now moves focus and scroll after changing panels.

## Verification

| Check | Result |
| --- | --- |
| Python regression using disposable PostgreSQL with GoTrue 2.199.0 and local test accounts | 48 passed, zero skips, including process restart, editor grant/revocation, stale member rejection and migration guard |
| Frontend unit/contract checks | 26 passed, zero skips |
| TypeScript and Vite production build | Passed; Vite emitted a large-chunk warning |
| Playwright | Eight profile runs passed: desktop and mobile for sign-in/recovery, sharing, itinerary/settings and roster/navigation |
| Visual evidence | Desktop EN 1280×720 table/sidebar and mobile VI 390×844 cards/dock screenshots inspected |

The new browser test, [browser.py](../../../tests/e2e/navigation-members/browser.py), exercised keyboard activation and heading focus on desktop, touch on mobile, back/forward and reload, roster add/edit/removal, persisted section order, fallback for a hidden route and viewer contact redaction. All four itinerary activities survived the section change. All browser data were synthetic. No physical handset, hosted authentication, production data or deployment was used.
