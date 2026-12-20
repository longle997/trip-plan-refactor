# Issue #8 · Expenses, trip fund and settlement

- Added bilingual desktop expense tables, mobile dated cards, fund totals, member contributions and the settlement view. Used the original design's three fund metrics, expense/settlement tabs and form hierarchy. Expenses appears after Members by default without changing the relative order of other saved tabs.
- Owners and editors can add, correct and confirm removal of expenses and contributions. Expenses can include a date, time, payer, all or selected members, notes and a linked itinerary activity. Deleting the activity unlinks the expense without losing it.
- Calculations use exact integer VND. For 100,001 VND split across three members, the lowest two sorted IDs get 33,334 and the third gets 33,333. The fund includes initial plus additional contributions, less expenses. Initial attribution is not counted twice, and unattributed or unallocated amounts are shown rather than hidden.
- Historical referenced members stay in financial records while the active roster no longer lists them. New references must be in the active trip roster. Writes require authorization under the trip lock and a current revision; stale, invalid, or foreign references don't alter totals.
- Link viewers can read the same trip expense details as the original app, but cannot make changes or see roster phone numbers. Owner share copy now clarifies that hiding a section doesn't make it private.
- Independent read-only review checked arithmetic, locking, member history, unlinking, rollback and the scope of read-only links.

Receipts are tracked in #10. Expense-specific custom fields from the original, an expense shortcut inside the activity editor, and exact pixel parity are not claimed here. The expense editor can already link to an existing activity. No deployment or merge.

## Verification

- 64 backend tests, including real service restart, and 30 frontend tests passed with no skips. TypeScript/Vite build passed with bundle size warnings.
- Four Chromium profiles passed against fresh local PostgreSQL and GoTrue: expense/settlement and roster/navigation at 1280×720 desktop and 390×844 touch mobile. The test created, edited and deleted an expense in the real UI, selected participants and an activity, recorded a contribution, checked exact totals and invalid-entry atomicity, and reloaded the read-only trip.
- Inspected six desktop/mobile comparison states with original Figma. Synthetic fixtures only; no physical device, hosted services, or production data.
