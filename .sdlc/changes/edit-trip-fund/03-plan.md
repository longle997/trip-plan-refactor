# Implementation Plan — Correct trip fund amounts

> Revision: r1 · Spec: 02-spec.md r1 · Status: awaiting approval

## Summary

| **Item** | **Decision** |
|---|---|
| **Outcome** | Owners and editors can correct the initial fund and existing top-ups while preserving trip data and revision protection. |
| **Approach** | Extend the existing fund editor and full-trip save; add a forward-only database migration. Retain each contribution's ID and ordering, replacing only its amount. |
| **Execution** | Implement sequentially in the shared worktree; existing uncommitted work is preserved. Independently review the integrated snapshot. |

## Implementation tasks

| **Task** | **Action / outcome** | **File operation and path** | **Specific code change** | **ACs** | **Blocked by** |
|---|---|---|---|---|---|
| **T1** | Permit correction while preserving existing records | **CREATE** `supabase/migrations/20261206000002_edit_fund.sql` | Remove the initial-amount immutability trigger using a new migration; preserve amount constraints and existing data. Confirm the filename remains unused at implementation time. | **AC-01**, **AC-04**, **AC-07** | None |
| **T1** | Save corrections atomically | **UPDATE** `backend/app/store.py` | Under the existing trip lock and revision check, validate changed initial/top-up amounts; retain existing contribution IDs/order, reject removal/reordering, update existing rows scoped by trip, and append new entries as before. Preserve prohibition on deleting an existing fund. | **AC-01**, **AC-02**, **AC-04**, **AC-05**, **AC-06**, **AC-07** | T1 migration for integrated execution |
| **T1** | Verify persistent behavior | **UPDATE** `backend/tests/test_store.py` | Replace the prior immutable-amount assertion with corrections, invalid values, stale revisions, permissions and preservation checks against disposable PostgreSQL. | **AC-01**, **AC-02**, **AC-04**, **AC-05**, **AC-06**, **AC-07** | T1 save and migration |
| **T1** | Update schema smoke coverage | **UPDATE** `supabase/tests/schema_integrity.sql` | Replace obsolete trigger rejection check with update and recalculated-balance assertions. | **AC-01**, **AC-03**, **AC-04** | T1 migration |
| **T2** | Let editors correct fund values | **UPDATE** `frontend/src/Fund.jsx` | Add editor-only controls for initial amount and individual existing top-ups, using current number validation and strict revision checks; preserve view-only display. | **AC-01**, **AC-02**, **AC-03**, **AC-04**, **AC-05**, **AC-06**, **AC-07** | None for UI work; T1 for integrated persistence |
| **T2** | Verify UI and balance | **UPDATE** `frontend/src/fund.test.js` | Cover correction, unchanged other entries, invalid values, negative balances, view-only controls and strict revision submission. | **AC-01**, **AC-02**, **AC-03**, **AC-04**, **AC-05**, **AC-06**, **AC-07** | T2 UI |
| **T3** | Align schema documentation | **UPDATE** `supabase/README.md` and `docs/superpowers/requirements/phase-03-database/P3-01-trip-data-model.md` and `docs/superpowers/requirements/phase-03-database/README.md` | Replace obsolete immutability claims with the approved correction behavior; inspect related fund requirements for further conflicting statements. | **AC-01**, **AC-02**, **AC-07** | T1/T2 final behavior |

## Design decision

Use in-place correction under the existing revision-checked transaction, rather than deleting and recreating fund records or adding an audit log. This preserves contribution identities and follows the user's decision to replace amounts without history. A forward migration changes the existing database invariant without editing applied migration history.

## Verification

| **AC / task** | **Test seam** | **Expected evidence** |
|---|---|---|
| **AC-01–04 / T1–T2** | Frontend fund tests and disposable PostgreSQL round-trip and schema smoke tests | Corrected initial/top-up values persist, totals recalculate and invalid amounts fail without partial writes. |
| **AC-05–07 / T1–T2** | Permission/revision tests and UI viewer assertions | Unauthorized and stale writes fail; unrelated fund entries and trip data remain unchanged. |

**Integration checks:** Run `npm test` and `npm run build` in `frontend/`; run backend tests and schema smoke checks using a freshly prepared disposable database with all migrations. Exercise demo and integrated persistence where feasible; report any browser/Supabase limitations. Run fresh independent review against the exact integrated snapshot.

## Risks and boundaries

| **Risk / dependency** | **Impact** | **Mitigation or decision** |
|---|---|---|
| Migration and backend must be deployed together | The old trigger rejects initial-fund edits until the migration is applied. | Validate in a disposable database; document ordering. Production migration/deployment is not authorized by this plan. |
| Concurrent updates | A stale full-trip save could overwrite a correction. | Keep existing trip-row lock, revision validation and strict frontend fund edit handling. |
| Existing dirty workspace | Unrelated work could be overwritten. | Integrate with current files without reverting existing changes. |

**Included roots:** `/home/long/trip_plan/trip-plan` for the specified feature and tests.
**Excluded / read-only roots:** all other roots and existing databases.
**Separate authorization:** applying migrations to an existing or deployed database, and deployment.

## Handoff

**READY** — owner reviews Plan r1 before implementation under the Extended workflow.
