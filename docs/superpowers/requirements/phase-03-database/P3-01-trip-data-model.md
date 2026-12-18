# P3-01 — Define the persistent trip information model

**Phase:** Database Design and Implementation  
**Business outcome:** The product can retain and retrieve every piece of information a group enters in a trip.

## Requirements

### Trip, identity, and schedule

- Represent trip identity, title, schedule style (`parts` or `hourly`), revision, owner, editor membership, and view-link access state. The first day may have an optional date; ordered days have independent optional dates.
- Represent ordered days and activities with stable identifiers, day-part, name, detail, location, optional validated Maps URL, start time, notes, and custom values. Day-part and hourly views must use the same activities and must not require 24 preset rows.
- Keep authenticated owner/editor identities separate from People roster rows and free-form expense payer names. A valid view link confers read-only access; it is not an editor identity.
- Represent ordered built-in and custom sections, custom section names and rows, and per-section column definitions, order, types (text, time, selection, location), selection choices, and row values. Preserve built-in fields independently of custom columns.

### Built-in content

- **People:** name, optional phone, and custom values.
- **Expenses:** description, positive whole-VND amount, free-form payer, optional date and notes, optional receipt reference, and custom values. VND is the current product currency; do not represent currency-formatted strings as numeric amounts or require a multi-currency workflow.
- **Hotels:** name, location, optional phone, ordered multiple photo references, custom values, and votes. Preserve at most one current hotel choice per authenticated voter per trip; votes must target a hotel in that trip. Vote counts and ties can be derived from current votes.
- **Transit:** mode, required start time and pickup location, optional arrival time, date and contact phone, and custom values. **Rented vehicles:** rental business name, optional phone and location, pickup and return dates, and custom values. Preserve location names and supported Maps link behavior where applicable.
- **Trip cover:** an optional uploaded image reference; an absent image selects the frontend's default illustration. The shared mountain-header artwork is a frontend asset, not per-trip data.
- **Fund:** an optional nonnegative initial amount and ordered positive additions with optional dates. Authorized editors may correct the initial amount and individual additions. Existing additions without a recorded date remain undated. Current balance equals the initial amount plus additions minus all current expenses, including expenses entered before the fund was initialized; it may be negative. Derive totals from canonical data, or ensure any stored aggregate cannot diverge or double-count on expense create, edit, removal, or import.

### Representation and integrity

- Preserve relationships, stable row identity and ordering across save/reload, including empty sections, optional values, missing dates, and legacy trips without a fund, cover, or later-added fields. Define defaults or migrations without silently discarding data.
- Use exact whole-unit integer arithmetic for money. The current client accepts individual amounts up to JavaScript's safe-integer limit and uses `BigInt` for totals. Define and test database aggregate limits and the API representation for totals and balances before integration; do not silently round, overflow, or serialize unsupported `BigInt` values as JSON numbers.
- Deleting a hotel removes its votes and photo associations; removing a day removes its activities. Removing the Expenses section clears its expenses while preserving the fund, which is visible again if the section is restored. Define corresponding behavior for section removal and associated custom content.
- For confirmed Excel replacement, support the six imported data groups (itinerary, people, expenses, hotels, transit, and rented vehicles) as a complete replacement, including clearing groups represented by empty sheets. Remove replaced rows' custom values, receipt/photo associations, and hotel votes; preserve trip identity, access state, custom sections, column definitions, cover, and fund. Fund balance must reflect the replacement expenses.
- Isolate every trip and its related rows and attachments from other trips; model constraints and relationships must support backend authorization and safe deletion.

## Acceptance criteria

- A persisted trip round-trips all fields above, their ordering, custom values, optional fields, and associated asset references without cross-trip leakage or accidental data loss.
- Schedule-mode changes preserve the same activities; missing dates and times and an empty day remain representable.
- Exact VND amounts and fund calculations remain correct for initialization, top-ups, expense edits/removals, negative balances, and imported replacements, within explicitly documented and tested limits.
- Duplicate votes for a user/trip, cross-trip hotel references, and invalid ownership relationships are rejected by the appropriate constraints or authoritative transaction logic.
- Removing or replacing content preserves the explicitly retained data and removes the intended associations. Authentication, account membership, storage lifecycle, and access enforcement are addressed by the integrated system rather than inferred from the UI.

## Design decisions to resolve

Choose a schema and migration strategy, exact money and aggregate ranges, and API serialization compatible with the current frontend before implementation. Avoid treating the present browser object shape as an already-approved database or API contract.
