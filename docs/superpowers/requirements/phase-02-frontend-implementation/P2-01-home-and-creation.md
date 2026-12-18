# P2-01 — Implement home and trip creation

**Phase:** Front-end Implementation  
**Business outcome:** A traveler can start a trip or open an existing trip from its link.

## Requirements

- Show TripPlan branding on the Vietnamese home and trip views. Offer **Tạo chuyến đi** and an **Mở chuyến đi** path that accepts an existing trip link.
- Open the trip creation dialog from the home view and trip workspace. Collect a trip title, a schedule style (**Theo buổi** or **Theo giờ**), and an optional start date.
- On successful creation, open the itinerary and make a view-only share link available through the sharing controls. The owner manages editor membership separately.
- Show the current trip and recently opened trips in the desktop sidebar. Allow the browser to remember recent links for convenience. Keep the shared trip as the source of trip contents.
- Creating a trip requires sign-in. An existing valid view link can be opened without signing in.

## Acceptance criteria

- A traveler can complete creation with either schedule style and with or without a start date.
- The new trip opens to its itinerary. The header shows its title and current schedule style, and the sharing dialog shows its view-only link.
- A traveler can paste an existing link to resume a trip and return to the home view from the workspace.
- Empty, invalid, submitting, and failed states give clear feedback in Vietnamese.

## Current workspace behavior

- Owners can edit the trip title and delete a trip after confirmation; stale deletes are rejected.
- The itinerary summary uses a default illustration until an editor uploads a cover image, with an option to restore the default. The separate mountain artwork backgrounds the trip header.
- In demo mode, trips and attachments are stored in the current browser’s IndexedDB, so another browser or device does not share those records.
