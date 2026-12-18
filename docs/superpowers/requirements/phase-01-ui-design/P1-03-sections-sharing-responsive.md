# P1-03 — Design sections, sharing, and responsive states

**Phase:** UI Design  
**Business outcome:** Travelers can move between trip sections, understand shared access, and use the planner on a small screen.

## Requirements

- Design one section navigator and one main content area for Itinerary and additional trip sections.
- Include adding a blank section or preset, renaming, reordering, and removing sections.
- Show People as a roster with name and phone number. Distinguish roster entries from authenticated editors.
- Show Expenses with description, amount in VND, paid-by name, date, notes, optional receipt, total, and a shared fund with initial amount, contributions, spending, and balance.
- Design copy-link and rotate-link states. Explain that a current share link grants read-only access; the owner separately grants editing access to signed-in members.
- Include loading, empty, save/error, invalid/rotated link, and confirmation feedback as appropriate to the core flows.
- Ensure navigation, table actions, and share controls remain usable on phone widths.

## Acceptance criteria

- Handoff covers section navigation and all required People and Expenses fields.
- Copying and rotating a share link clearly explain view-only access for link holders and the separate member editing controls.
- The invalidated-link state gives a clear recovery path for someone who still has the trip owner's previous URL (for example, obtain the replacement link from a collaborator).
- Core actions do not rely on hover alone and have legible focus and touch states.

## Current section designs

- Hotels use a table with multiple photos, an image preview with previous/next navigation, voting, and custom columns.
- Transit includes vehicle plans and a rented-vehicle subtab. Location fields offer Google Maps links where implemented.
- Editors can download an Excel template and preview a validated upload before confirming replacement of standard section data.
