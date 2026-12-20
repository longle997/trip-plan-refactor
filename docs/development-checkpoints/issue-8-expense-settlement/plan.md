# Issue #8 · Expenses, trip fund and settlement

Base: tested PR #17 visual head 339cf1e. Only the refactor branch and disposable test services are writable. No payments or production actions.

- Restore the approved desktop/mobile expense, settlement and add-expense states (D06/D07/D37 and M06/M07/M37), retaining the corrected shared shell, compact navigation and accessible controls. Use the existing languages, a dated desktop grid and mobile grouped cards, and explicit confirmation before row deletion.
- Add structured, revision-locked expense and contribution writes. Dates/optional times, roster payer, all/selected participants, notes and existing itinerary links are validated. Preserve older payer/participant identities; new rows can only refer to current trip roster members. Expense rows survive activity removal and unlink.
- Compute amounts in whole VND without floating point. Split by sorted stable IDs; put remainder units into the earliest IDs. Initial attribution cannot exceed initial fund, contributions add to balances without double counting, spending reduces the available fund. Warn on unattributed initial funds or an expense with no active participants.
- Validate and persist through real local PostgreSQL and synthetic GoTrue sessions. Use exact known allocation totals, revisions, editor/viewer rules and state after reload. Perform synthetic four-day Chromium checks on 1280×720 desktop and 390×844 touch mobile and compare against original design.
- Receipts/attachments remain #10; no live data, merge or deployment.
