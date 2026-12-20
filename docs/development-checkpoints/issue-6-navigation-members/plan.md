# #6: Trip navigation and member roster

## Intent

Restore the trip workspace's desktop and mobile navigation and a real roster. A roster entry is not a login, editor grant, or voting identity.

## Implementation

1. Add trip-scoped member rows with stable IDs, name and optional phone. Write commands use the same locked editor and revision checks as itinerary edits. Confirm individual removal; if later dependent records reference the member, do not silently rewrite them.
2. Share one navigation definition across desktop sidebar and mobile dock. Only offer routes with working content, starting with Itinerary and Members. Keep deep links and back/forward working, preserve itinerary drafts on failed actions, and give controls a touch-sized target and visible keyboard focus.
3. Save section order and visibility without deleting data. Do not let the user hide all implemented sections. Keep later sections and any irreversible section deletion out of this ticket.
4. Localize entry form, validation, empty/loading/access states and section controls in English and Vietnamese. Keep member management separate from access management. Do not expose phone numbers to anonymous share-link viewers; give viewers the roster names and no edit controls.
5. Check original evidence: P2-03, P2-04, P6-02 and SectionNav.jsx; use the accepted visual reference privately. Start with HTTP acceptance tests; prove add/edit/delete/reload, conflict, editor and viewer behavior, deep-link/back/forward, visible active section, and order after reload. Capture the synthetic four-day desktop and mobile verification.

## Scope

Existing TripPlan refactor stack only. No files or settings in the original repo or production. No merge/deploy. Later issues own other content sections, expenses, polls and full workbook/storage.
