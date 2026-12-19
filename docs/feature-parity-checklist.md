# Feature parity checklist

This is a migration checklist, not verified release coverage. The original TripPlan app is the visual and behavior reference. The original docs' phase-05 integration matrix is an evidence source, not a source-code dependency. Do not infer that a check passed simply because it passed in a prior implementation.

| Slice | Original behaviors to preserve | Primary proof |
| --- | --- | --- |
| Foundation | Landing, trip list, trip create, date ranges and per-day activity editing; both languages; original layout rhythm at both screen sizes. | Start both services, create four-day trip, create one activity each day, edit and reopen; test locale storage. |
| Identity and Postgres | Sign-in/out, signup, recover password, private original trips, reopen from My Trips. Storage survives deployment restart and migrations are non-destructive. | Disposable Postgres and Auth/mail test fixtures plus a separate staged live provider run. |
| Itinerary extras | Date and day-management actions, grouping by session/time, details, map links, notes and custom columns. | Four days with mixed sessions and fields; save, edit, cancel and reload. |
| Collaboration | Owner/editor/viewer controls, permissions, invitations, link copy/rotation, viewer navigation and stale-write handling. | Two authenticated contexts plus anonymous viewer, revision conflict and old-link rejection. |
| Trip sections | Members, lodging, transport, rentals, check-ins, food, custom sections, row actions, reorder/hide and per-section filtering. | Multiple rows at both widths; tablet/mobile sticky/pointer review; verify persistence and empty states. |
| Expenses | Payers and participants, inclusive/exclusive splits, dated contributions, exact VND amounts, fund balance and settlement. | Known four-day amounts calculated on frontend and backend; compare expected totals and per-person result. |
| Polls | Create votes with options, submit/protect individual ballots, reopen results and owner actions. | Two signed-in participants and one separate viewer; record role-dependent controls. |
| Excel and media | Download workbook template; validate, preview, confirm Replace/Append; preserve omitted sheets; upload named assets and show galleries/receipts. | Generated four-day workbook with 8 sheets + images, invalid fixtures, storage authorization and persistence. |
| Release readiness | Correct empty/error/loading states, keyboard/touch navigation, both locales across all flows, authenticated deployment and rollback. | Feature-by-feature desktop/mobile report, explicit skips, and test-only audit of each external dependency. |

Fix known usability issues only with separate documented behavior tests. In particular, the earlier build showed a custom-table sticky name column blocking its row menu at 390 px and search that did not normalize Vietnamese accents. Do not copy either defect as a design requirement.
