# Trip Planner Design

## Intent

Build a polished website for groups planning a trip together. The central experience is a flexible, day-by-day itinerary grid. The user chose the whole-trip grid mockup because it keeps the schedule visible as a table while leaving room for custom fields and separate trip sections.

Invited travelers should be able to edit the same trip through a share link, without creating accounts. The site should feel like a focused travel-planning product rather than a generic AI interface.

## Goals

- Create a trip and organize its itinerary in a table grouped by day.
- Support a default morning / afternoon / night schedule and an hourly schedule.
- Let editors add rows and custom columns with text, time, selection, and location types.
- Make location values open Google Maps through a normal link; no Maps API or embedded map is needed.
- Keep multiple sections in one trip. Start with an itinerary section and let editors add sections such as People and Expenses.
- Let every person with the trip’s edit link modify trip content from their own browser.
- Save trip data centrally so all collaborators see the same plan across devices and sessions.
- Give the site a distinctive, readable travel-planning visual style with responsive behavior.

## Non-goals

- AI-generated itineraries, chat-based planning, or travel recommendations.
- Reservations, flight or hotel integrations, or an embedded map.
- User accounts, email invitation delivery, or editor-specific roles in the first version.
- Automatic expense splitting or settlement calculations in the first version.
- Offline editing or conflict history.

## Anti-goals

- A chat-first or prompt-first interface.
- A rigid itinerary that prevents people from adding their own fields or sections.
- Treating the Participants or Expenses sections as separate products with unrelated navigation.

## Approaches

1. **Hosted Site with a database — selected.** Build a Sites app with server behavior and D1 storage. A unique share link grants edit access to one trip. This fits the user's choice, keeps data synchronized across browsers, and avoids account setup for every traveler. It requires a public Site surface and careful authorization on every trip-data request.
2. **Custom app with separately chosen hosting and database.** This allows more control over infrastructure and future portability, but adds hosting and service setup that the current empty workspace does not provide.
3. **Static browser-only app.** This is simpler, but each browser would have its own copy of the plan and collaborators could not share edits. It does not meet the core requirement and is excluded.

## Product structure

### Home and trip creation

- The public home page offers “Create a trip” and a way to open or paste an existing trip link.
- Trip creation asks for a title, a schedule style (day parts or hourly), and an optional start date.
- Each itinerary group carries both an ordinal label (Day 1, Day 2, …) and a calendar date. If dates are not known yet, editors can add them later; when a start date is entered, subsequent dates can be filled automatically as days are added.
- Creation opens the itinerary and produces a unique edit link. The current browser can keep a local list of recently opened trip links for convenience; this list is not the canonical data store.
- There is no public directory or search of trips.

### Itinerary grid

- The default section is **Itinerary**.
- The table is grouped by trip day. Show both the ordinal day and calendar date in the day group. Day and schedule block are the leading schedule fields; the remaining columns are editable trip fields.
- Suggested default fields: Activity (text), Location (location), Start time (time), and Notes (text). Schedule mode supplies either Morning / Afternoon / Night blocks or hourly rows.
- Editors can add and remove rows and add, rename, reorder, or remove custom columns.
- Custom column types are text, time, selection, and location. Selection options can be edited. A location stores a readable place name and a Google Maps URL; the cell opens Maps in a new tab.
- Keep the leading day and schedule fields visible while horizontally scrolling the custom columns. On small screens, retain the table structure and allow horizontal scrolling rather than converting the planner into unrelated cards.

### Sections

- Each trip has a single section navigator and a main content area. Selecting a section opens its table.
- Editors can add a blank section or start from a preset. Sections can be renamed, reordered, and removed.
- **People** preset: name and phone number. These rows are a trip roster, not authenticated editor identities.
- **Expenses** preset: description, amount, paid by, date, and notes, with a trip total. It records what the group paid but does not calculate shares or balances.
- Additional sections use the same editable table model and supported column types.

### Collaboration and share links

- No account is required. Anyone holding the current trip link can read and edit every section.
- The link is a bearer capability: forwarding it also forwards edit access. The UI should say this plainly when copying or rotating a link.
- Editors have equal access in the first version. Any current editor can rotate the link; rotation invalidates the previous link and displays a replacement. This avoids an owner account but means collaborators are trusted equally.
- The site itself must accept anonymous visitors so collaborators do not need to sign in. Trip data is only returned when a valid, unguessable per-trip token is supplied. Store a hash of the token rather than the plain value, and validate it on the server for every read and write. Keep tokens out of logs and analytics.
- Shared changes should appear in other open browsers within a few seconds. Use lightweight polling for the first version. If two people change the same cell before seeing each other's change, the latest saved value wins; do not build a version-history interface.

## Visual direction

Use the selected whole-trip grid as the visual anchor. Give it the feel of a carefully made travel notebook: evergreen as the main accent, a light paper-like surface, small clay accents, and serif display headings paired with a clear sans-serif interface font. Keep table content legible and controls compact but obvious. The design should prioritize the itinerary and section navigation; it should not include an assistant panel or AI-style prompt cards.

## Technical direction

- Use the Sites Vinext starter because the app needs server-side authorization and database access.
- Use Cloudflare D1 for trips, sections, column definitions, rows, and edits. Keep browser storage limited to convenience data such as recent links and display preferences.
- Define a trip-scoped API. The Worker validates the edit token before returning or changing trip data; client-side checks alone are insufficient.
- Treat the share token as a secret capability, use cryptographically random tokens, and replace the stored token hash when the link rotates.
- Keep Maps integration as stored links; no external API key is needed.
- The Site audience must be public to support anonymous share-link access. Trip contents are not listed publicly, but anyone with a trip link can read and edit that trip.

## Success criteria

- A traveler can create a trip, pick day parts or hourly scheduling, and begin with an itinerary table.
- Itinerary groups show Day 1, Day 2, etc. and their calendar dates when known; dates can be added later.
- A traveler can add a row, add and configure a column, create a People or Expenses section, and enter values without leaving the trip.
- A location entry opens its Google Maps URL.
- A second browser can open the edit link, make a change, and see shared data persist; an already-open collaborator view reflects changes within a few seconds.
- Rotating a share link invalidates the old link while preserving the trip data.
- The main screen reads as a polished trip-planning tool on desktop and remains usable on a phone.

## Decisions left to the builder

- Choose the exact D1 schema and API granularity while preserving the table and link-access behavior above.
- Choose sensible empty states, field validation, loading/error feedback, and keyboard interaction details.
- Decide how a visitor supplies the “Paid by” name when adding an expense; do not require an account.
- In hourly mode, create schedule rows only when an editor adds them; each row has an editable time rather than prepopulating 24 hours.
- Store a currency on each expense and show totals grouped by currency, with no exchange-rate conversion.
- Keep implementation focused on the first-version scope; do not add account systems, expense settlement, or AI planning.

