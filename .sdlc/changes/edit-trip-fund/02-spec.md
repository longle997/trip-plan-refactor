# Spec — Correct trip fund amounts

> Revision: r1 · Source: user request and approved Intent r1 · Status: awaiting owner acceptance

## Outcome
Trip owners and editors can correct the saved initial fund and individual top-ups, and see the resulting balance. Corrections replace prior amounts without retaining a correction history, as selected by the user.

## Acceptance criteria

| **ID** | **Scenario and required behavior** | **Source and basis** |
|---|---|---|
| **AC-01** | **Given** an existing trip fund and an owner or editor<br>**When** they edit and save its initial amount<br>**Then** the new amount replaces the previous amount and remains after reopening the trip. | **OWNER_ACCEPTED** — request and Intent r1 |
| **AC-02** | **Given** one or more saved top-ups and an owner or editor<br>**When** they edit and save one top-up amount<br>**Then** only that entry's amount changes and the updated value remains after reopening the trip. | **OWNER_ACCEPTED** — request and Intent r1 |
| **AC-03** | **Given** a successful correction<br>**When** fund totals are displayed<br>**Then** initial fund, top-ups and balance reflect the corrected amounts and all current expenses; a negative balance remains allowed. | **OWNER_ACCEPTED** — Intent r1 and existing fund behavior |
| **AC-04** | **Given** an attempted correction<br>**When** the initial amount is negative, a top-up is not positive, or an amount is not a safe whole VND value<br>**Then** the correction is rejected and saved data remains unchanged. | **SOURCE_BACKED** — existing validation and database constraints |
| **AC-05** | **Given** a viewer, an unauthenticated user or an unauthorized user<br>**When** they attempt to change fund amounts<br>**Then** the interface offers no edit controls to viewers and the backend rejects unauthorized writes. | **SOURCE_BACKED** — existing trip permission contract |
| **AC-06** | **Given** a trip changed after an edit began<br>**When** a stale fund correction is submitted<br>**Then** it is rejected without overwriting the newer data and the user is prompted to check the latest trip. | **SOURCE_BACKED** — existing strict revision behavior |
| **AC-07** | **Given** a correction is saved<br>**When** the trip is reloaded<br>**Then** unrelated fund entries, expenses, trip data and access settings are preserved; the prior corrected amount is replaced rather than kept as correction history. | **OWNER_ACCEPTED** — Intent r1 and user answer selecting replacement |

## Verification examples

| AC | Example to verify | Expected evidence |
|---|---|---|
| AC-01–03 | Correct initial and one of multiple top-ups; include existing spending greater than the fund. | Persisted values and negative balance reflect the correction. |
| AC-04 | Try negative initial amount, zero top-up, fractional and unsafe integers. | Clear rejection with no partial update. |
| AC-05–07 | Attempt viewer and stale writes; edit in demo and integrated modes. | Access denied or conflict; unrelated data preserved. |

## Scope

| In scope | Out of scope |
|---|---|
| Correcting saved initial and individual top-up amounts, their display, persistence and validations. | Deleting fund entries, changing expenses, retaining correction history, production migration or deployment. |

## Decisions needed

None. The user selected replacing the previous amount without correction history.

Checklist: criteria are numbered, source-backed, testable and consistent with the approved intent; examples and scope are stated separately. READY for owner review.
