# Issue #11 — Four-day parity verification

Baseline: PR #20 head `ac5487c32fe82fc62e82d2c1e328b5f513de848f`, tree `f2e2abe474b0a94e87bcbb3d44cbc359480e452a`. Original reference checkout `8a8590a9021fc149ff01bca2e8bbe5dcb880e80d`. No production credentials, production data, merge, or deployment.

1. Capture a fresh baseline on disposable PostgreSQL and local Supabase Auth, with 1280×720 English and 390×844 Vietnamese four-day profiles.
2. Record the branch/commit, numerical suite results, each integrated workflow, and sampled Figma comparison. Keep Figma screenshots private.
3. Reconcile known parity gaps with original source. Restore the smallest independent user workflows first, while preserving existing contracts and permissions.
4. Re-run affected Playwright profiles on each changed snapshot, then repeat the combined audit before closing or representing the rewrite as ready.

## Source-confirmed gap order

1. Poll results: editor/owner can open a prefilled entry using the selected option, across itinerary, lodging, transport and rentals. A new draft must not persist until Save; viewers must have no control. Read original `frontend/src/Vote.jsx:86` and `frontend/src/main.jsx:121–126`.
2. Itinerary expense: original activity form has an expense path and persists the link (`frontend/src/Itinerary.jsx:262,383`). The reverse linking flow in the rewrite is not full parity. Reuse the existing finance validation and protect revision counts. Describe any substitute interaction explicitly.
3. Expense custom columns: add types, revision-aware column management, saved values and rendered rows. Compare original `frontend/src/Sections.jsx:430,444`. Test no settlement totals change, and guard destructive column deletion.
4. Manual image uploads and GIF/WebP: inventory cover, lodging, receipts, check-in and food. Prove access, lifecycle/cleanup and safe decode/size handling. Do not expose private asset addresses or keys. Workbook PNG/JPEG already verified in #10. Restore only original behavior, not an expanded storage product.
5. Mobile first-view parity: original itinerary controls use less vertical space. Compare compact layout for long title and more than four days; preserve keyboard, touch accessibility, and current Excel access.

Original legacy standalone hotel voting is explicitly retired (`backend/tests/test_store.py:274–276`); general hotel-category polls are the supported behavior. Do not restore a removed workflow.

Standalone provider services, physical devices, and a production proxy are outside this isolated run. Mark each untouched item as pending, not failed.

Additional parity finding: original owner-only whole-trip delete (`SectionNav.jsx:6–12`, `main.jsx:342–361`) is absent from the rewrite's route and workspace. Restore separately with explicit confirmation, stale-revision rejection and cascading/access-invalidation tests on disposable data only. Never delete an actual trip as part of verification.
