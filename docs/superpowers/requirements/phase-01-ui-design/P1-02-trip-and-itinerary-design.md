# P1-02 — Design trip creation and itinerary journeys

**Phase:** UI Design  
**Business outcome:** A traveler can see how to start a trip and understand the day-by-day plan at a glance.

## Requirements

- Design a public home page with “Create a trip” and a way to open or paste an existing trip link.
- Design trip creation for title, day-parts or hourly schedule style, and optional start date.
- Design the itinerary as a table with single-day navigation and an all-days view grouped by ordinal day and calendar date when known. Single-day rows do not repeat the day/date.
- Show the selected schedule structure: Morning/Afternoon/Night blocks or editor-added hourly rows with editable times.
- Include suggested Activity, Location, Start time, and Notes fields; show how editors add/remove rows and add, rename, reorder, or remove custom columns.
- Show location values as place names that link to Google Maps in a new tab.
- Preserve the table model on phones and make wide tables horizontally scrollable. Day and period context is provided by the selected-day control and group headings rather than repeated pinned day columns.

## Acceptance criteria

- A handoff covers home, creation, and the itinerary's normal, empty, and validation states.
- The design communicates that dates may be omitted at creation and added later; when a start date is known, later day dates can be filled as days are added.
- The proposed phone layout retains access to the same table information and actions through horizontal scrolling.
- Creating a trip requires sign-in in the current frontend. Location links do not require a Maps API, and the itinerary remains a table.

## Current workspace additions

- The itinerary header includes **Thêm ngày**, **Cài đặt ngày**, and **Thêm hoạt động**. Day settings can change dates or remove days with their activities.
- The trip summary displays a default map illustration or an editor-uploaded cover image. The mountain header artwork is a separate shared visual.
