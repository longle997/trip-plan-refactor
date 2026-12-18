# P2-05 — Show my trips on the home page

**Phase:** Front-end Implementation  
**Status:** Proposed  
**Business outcome:** A signed-in traveler can find and reopen their trips without saving a URL.

## Requirements

- Show a **Chuyến đi của bạn** list on the home page after sign-in. Include trips owned by the user and trips where the user is an active editor, identifying the user's role. Display each trip once.
- Load the list from the authenticated backend endpoint defined in [P4-06](../phase-04-backend-implementation/P4-06-list-user-trips.md). Do not use browser-local recent links as the source of the signed-in list.
- Display the trip name and available start date; clicking an item opens its trip workspace using the authenticated session. Refresh the list when the user returns home after creating or deleting a trip, and when the signed-in user changes.
- Show clear Vietnamese loading, empty, and error states, with a way to retry. Clear the previous user's list on sign-out or account change; an older in-flight response must not show another user's trips.
- Preserve the existing trip creation and paste-link flows. Visitors can still open valid view-only links without signing in; visiting through a view-only link alone does not add that trip to the authenticated list.
- Preserve demo mode. If a demo trip list is provided, derive it from the current demo user's browser-local data and do not imply that it synchronizes across devices.

## Acceptance criteria

- After creating a trip, signing out and signing back in, its owner sees it on the home page and can reopen it without a saved link.
- An active editor sees their shared trip once; pending or revoked editors do not see it after the list refreshes.
- A user cannot see another user's list after account changes; loading, no-trip, and failed-request states are understandable and retry works.
- Existing creation and view-link journeys remain usable on desktop and phone widths, with keyboard-accessible list controls.

## Dependencies

Requires the authenticated listing contract in P4-06 and the current or future Supabase sign-in flow. Password sign-in is specified separately in [P4-05](../phase-04-backend-implementation/P4-05-password-authentication.md).
