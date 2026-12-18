# Intent r1 — Correct trip fund amounts

## Problem and users
A trip owner or editor can initialize a fund and add contributions, but cannot correct either amount after saving. This prevents travelers from correcting mistakes or changing their minds.

## Outcome and scope
Allow authorized trip editors to correct the initial fund and individual additional fund amounts in the cost tab. Preserve the existing trip and expense data and recalculate displayed balances. View-only visitors retain read-only access. The current immutable-initial and immutable-contribution rules are superseded to the extent needed for editing.

## Evidence and boundaries
The request identifies initial and additional funds. `frontend/src/Fund.jsx` currently exposes only create/add controls; `backend/app/store.py` rejects changes to existing values, and `supabase/migrations/20261205000000_tripplan_schema.sql` installs a trigger prohibiting initial-amount updates. The existing revision and authorization protections must remain effective. This task does not authorize a production migration or deployment.

## Assumptions and open items
Editing changes recorded amounts; it does not imply deleting contributions or changing expense records. Whether correction history must be retained remains a design/specification question; no audit behavior is assumed. Success is the ability to correct saved amounts and see the resulting fund balance.

Checklist: problem, affected users, desired outcome, scope, existing evidence and exclusions are identified. READY for review of intent; detailed acceptance criteria and migration design remain for subsequent stages.
