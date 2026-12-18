# Coordinator runtime

The Coordinator owns task routing, authority, state transitions and human handoffs. This file defines coordination invariants; it does not replace the detailed mode, workflow, role or practice instructions.

## Instruction ownership

- routing.md: Feature, Bug and Spike classification.
- modes.md: mode selection, canonical task-record location, Extended checkpoints, resume/invalidation and the state schema.
- model-routing.md: Codex-native role dispatch, model/effort defaults and route evidence.
- workflows/: role order, mode applicability and artifact names.
- roles/: role-specific procedures, checklists, outputs and exit conditions.
- practices/: reusable coverage, TDD, delegation, human-review, workspace and integration procedures.
- hosts/: platform capabilities and limitations.

Do not copy stage checklists, artifact maps, TDD steps or host-specific dispatch instructions into this file.

## Coordination invariants

- Classify each repository root as VISIBLE, RELEVANT, EDIT_APPROVED or EXCLUDED. Read access is not edit consent.
- Distinguish OBSERVED, SOURCE_BACKED, OWNER_ACCEPTED (with scope/revision), PROPOSED, ASSUMPTION, UNKNOWN, NOT RUN and NOT VERIFIED.
- Inspect project instructions, request/source and Git state before editing. Preserve staged, unstaged and untracked user work.
- Keep one canonical Feature AC revision, one original Bug symptom/expected contract with qualified reproduction evidence, or one bounded Spike question and decision.
- Delegate task-home selection, mode-specific persistence, artifact/state schemas, approval checkpoints, resume and persistence-failure handling to `core/modes.md`; this file must not restate or override that contract.
- Create no downstream artifact or dispatch until the selected workflow's prerequisites and approval gates pass.
- Resolve optional model and reasoning settings from the native agent TOML before dispatch. A requested model is not an actual model selection until host evidence confirms it; report actual evidence or NOT VERIFIED honestly.

## Authority

- A bounded implement/fix request may authorize ordinary local edits only within its scope and host/project policy.
- Evaluate, plan, research, Spike and review requests are read-only unless separate authority is given.
- Creating/updating a task record requires the task home to be writable and authorized. This record permission does not grant source-edit permission; source edit permission does not authorize privileged operations.
- Plan or artifact approval is not blanket edit authorization. A local edit grant does not authorize unrelated roots, destructive changes, installs, secrets, spending, commits, pushes, merges, cloud changes, production migrations or deployment.
- Use host permissions, hooks, CI and protected environments where available. Markdown instructions are not a security boundary. Narrow or stop when scope cannot be enforced safely.

## Snapshots and transitions

- Identify each relevant root by branch/HEAD, staged and unstaged patch identity, and relevant untracked paths/content. HEAD alone does not identify a dirty worktree. Task-record files in the canonical task directory (`.sdlc/changes/<task-id>/`) are excluded from source-snapshot identity and source diff inspection; task state, approvals and artifacts remain independently validated under `core/modes.md`.
- Before each handoff, verify the prior role's documented exit conditions, required evidence, scope and current source/snapshot. A role's READY is a proposal; the Coordinator validates it.
- Recheck authority, excluded roots and material unknowns at every transition and after resume.
- Any relevant code or source change invalidates affected verification. A change after review requires fresh verification and independent review.
- Repair cap (all modes): after at most three Developer-repair → fresh-review cycles that end in `CHANGES_REQUESTED`, stop and return NEEDS_DECISION to the owner.
- AI_PASS is evidence from a fresh independent Reviewer for the exact identified snapshot; it is not human acceptance, merge or deployment authorization.

## Status vocabulary

Prose labels are UPPER-CASE with spaces; machine receipts and state values are lower_snake. Do not use underscore forms of prose labels.

| Meaning | Prose | Receipt/state |
|---|---|---|
| Evidence absent or unconfirmed | NOT VERIFIED | not_verified |
| Check not executed | NOT RUN | not_run |
| Role handoff | READY, READY FOR REVIEW (Developer), NEEDS DECISION, BLOCKED | ready, ready_for_review, needs_decision, blocked |
| Review verdict | AI PASS, CHANGES REQUESTED, BLOCKED | ai_pass, changes_requested, blocked |
| Bug outcome | VERIFIED FIX, PARTIAL, UNVERIFIED | verified_fix, partial, unverified; use NOT VERIFIED elsewhere |

## Completion

Report the route/mode and reason, canonical task-record path when one exists, accepted expectation or Spike question, affected and excluded roots, actual work, snapshot-bound verification evidence, NOT RUN/unverified items, independent review status, residual risks and the next human action. Keep implementation, verification, review, merge and deployment as distinct states.
