# Phase 2 — Front-end Implementation

## Business outcome

Travelers can create, organize, and share a trip in TripPlan. The current React frontend is the reference for delivered behavior; the [earlier mockup](../../../../.superpowers/brainstorm/1569-1796313814/content/trip-planner-mock-ui.html) remains historical design context.

## Frontend technology

- Implement the TripPlan frontend with React and JavaScript. Build all Phase 02 views and interactions as React components.
- Reuse components for shared controls such as section navigation, dialogs, editable tables, and feedback.

## Business requirements

- Use the TripPlan name in the browser title and app branding. Use Vietnamese for navigation, controls, dialogs, and feedback, with Vietnamese date, time, and number formatting and Vietnamese đồng (VND) for expenses.
- Implement the public entry and trip creation flows, the trip workspace, and the share-link controls. Provide Lịch trình, Thành viên, Chi phí, Khách sạn, and Di chuyển from the trip navigation.
- The current interface includes the mountain header, day-grouped itinerary, uploaded cover, hotel photo viewer, rented vehicles, shared fund, and Excel import. Connect shared reads and writes to the trip API when available.
- Preserve table usability on phones and keyboard access for core controls. Use browser-local recent trips and display preferences as convenience data.

## Phase completion criteria

- The React application includes the views and interactions specified in all four Phase 02 tickets.
- The home, creation, itinerary, roster, expenses, hotel, transit, custom-section, and sharing journeys can be exercised on desktop and phone widths.
- The interface uses Vietnamese and formats expense amounts and totals in VND throughout.
- Demo mode persists to browser-local IndexedDB. The client includes an HTTP/Supabase adapter for an integrated trip service, but API contracts, cross-device sharing, and backend support for newer fields remain unverified. Feedback should reflect actual save status.

## Tickets

- [P2-01 — Implement home and trip creation](P2-01-home-and-creation.md)
- [P2-02 — Implement the itinerary grid](P2-02-itinerary-grid.md)
- [P2-03 — Implement trip sections and presets](P2-03-sections-and-presets.md)
- [P2-04 — Implement sharing, feedback, and responsive behavior](P2-04-sharing-feedback-responsive.md)
- [P2-05 — Show my trips on the home page](P2-05-my-trips.md) (proposed)

## Verification and scope

- Frontend checks: `cd frontend && npm test` and `npm run build`. The suite includes itinerary, hotel, transit, cover, fund, Excel import, permissions/model, and numeric formatting tests.
- This is an implementation snapshot, not a claim of completed backend integration or comprehensive device/accessibility QA. Browser-local demo data is isolated by browser and origin.
