# Full workbook import implementation plan

**Goal:** Restore the eight-sheet TripPlan workbook workflow and protected photo/receipt imports without losing unrelated data.

**Base:** Verified refactor main `05bb73de7067298b96d048ca21d9793d0a91d44d`. The original repository is reference only.

**Acceptance:** [Issue #10](https://github.com/longle997/trip-plan-refactor/issues/10).

- [x] Check original template, legacy headers, row constraints and settlement rules. Inspect the original desktop and mobile Excel dialogs.
- [ ] Parse all eight tabs, preserving physical row numbers for workbook error messages and drawings. Distinguish absent sheets from header-only sheets; keep English itinerary compatibility. Verify this with workbook fixtures, malformed input and legacy header cases.
- [ ] Apply validated sheets in one revision-checked transaction, using existing repository and service rules. Add tests for stale revision, permissions, unknown/ambiguous payers, settlement protection, empty sheets and unrelated data.
- [ ] Restore the desktop dialog and mobile sheet, preview by tab, show row errors, and require explicit mode and confirmation. Persist supported hotel/food photos and expense receipts with per-trip access enforcement and cleanup. Validate type, size and row targets before writing.
- [ ] Run backend and frontend suites and build, then import into synthetic four-day trips on desktop and mobile. Verify reopens, attachments, authorization and safe failure. Compare screenshots privately against the original Figma; publish a test report without private assets.
- [ ] Open a PR after verification and post evidence on #10. Do not merge or deploy. Continue to #11 only after #10 verification.

## Rules

Append never clears a sheet. Replace changes only sheets explicitly present. Stale, malformed or unauthorized operations leave the whole trip unchanged. Preserve access grants, settlement history and polls. Exercise all eight worksheets in one browser fixture; also test a subset and header-only workbook individually. All storage and account tests use disposable resources.
