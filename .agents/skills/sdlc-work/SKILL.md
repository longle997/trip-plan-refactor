---
name: sdlc-work
description: Coordinate feature delivery, bug diagnosis/fix, or bounded technical research in this project. Select Quick, Standard or Extended; Extended uses revision-specific approvals. Use for engineering work, not general Q&A.
---

# SDLC work — coordinator

The main Codex agent owns routing, mode selection, task state, permissions, approvals, handoffs and integration. Use this skill only when explicitly invoked. Follow `references/practices/progress.md` and `references/practices/observability.md` for live progress and optional diagnostic tracing.

## Route

1. Read `references/core/routing.md`, `references/core/modes.md`, `references/core/runtime.md`, and `references/core/model-routing.md`. Inspect the request, project instructions, relevant roots and Git state. If `.ai-sdlc/context/` exists, validate freshness using `references/practices/project-context.md`.
2. Classify task type (feature, bug or spike) and requested/effective mode separately; explain scope, reason, risk and unknowns. The first non-empty final-answer line must be exactly `SDLC_ROUTE: task_type=<feature|bug|spike>; mode=<quick|standard|extended>`. Repeat it on resume and escalation.
3. Read only the matching `references/workflows/{feature,bug,spike}.md`; then load only the current role and practices needed. Roles own procedures, and `core/modes.md` owns task-home, artifact/state schemas, approvals, resume and persistence failures.

## Execute

1. Follow the chosen workflow and its stage order. Apply the applicable role checklist; keep one canonical acceptance-criteria revision or original Bug contract. For Extended, execute only the current stage and follow the exact-revision approval and resume protocol in `core/modes.md`.
2. Prefer inline work for Quick and small, sequential or shared-state tasks. For other applicable Intent, Spec, Architect, Developer or Researcher responsibilities, delegate only if useful independence, specialization or safe parallelism warrants it and the host can actually dispatch the corresponding native `.codex/agents/<role>.toml` profile. Apply `references/practices/delegation.md`. Parent retains decisions, stage output, integration and verification. Do not spawn one agent per stage solely to follow the workflow.
3. Before delegated work, resolve the native agent and its optional model/effort settings per `references/core/model-routing.md`. Omitted model or effort means host/session defaults; never invent an actual model, effort, dispatch, isolation or evidence. Record the route from host-generated evidence, or `not_verified`.
4. Use practices by responsibility: `discovery-interview.md` for Intent/Spec decisions; `coverage.md` for requirement classification; `project-context.md` for relevant source context; `smallest-change.md` for implementation; `tdd.md` for meaningful tests and evidence; `delegation.md` for bounded workers; `review.md` for human decisions; `workspace.md` for multi-root work; `integrations.md` for opt-in integrations. Do not load unrelated references or full project maps.
5. Developer owns implementation, verification and integration. After authorized Feature/Bug code changes, require a fresh independent Reviewer. Before dispatch, capture each root's HEAD, staged/unstaged diff and relevant untracked path/content; compute SHA-256 of the exact review payload and include it in the handoff. Use `scripts/sdlc/review_bundle.py` when practical to assemble the exact payload, including accepted expectations, verification, scoped staged/unstaged diffs and relevant untracked content; inspect for secrets and give the reviewer the bundle plus SHA-256. Its base64 fields must be decoded to inspect the actual evidence. Recompute the bundle against the same inputs after handback. If changed, re-verify and request a fresh review. Reviewer inspects the integrated snapshot and evidence directly and must not delegate.
6. Coordinator sets INDEPENDENCE only from host evidence of a distinct Reviewer session. If a fresh independent Reviewer cannot be verified, report `INDEPENDENCE: NOT VERIFIED` and `REVIEW: PENDING`; never claim AI_PASS. Do not finish a code-change task while a required dispatched Reviewer handback is outstanding. A reviewer instruction to avoid writes is not a sandbox boundary.
7. Reassess risk, authority, source freshness and scope at each transition. A local edit grant does not authorize privileged operations or excluded roots. Do not invent tests, approvals, review independence, selected models or host capabilities. Follow the repair cap in `core/runtime.md`.

## Resume

Resolve the task ID or record path to its canonical task directory. Reload state and pending artifacts; verify exact revision, approvals, scope, project instructions and source/Git snapshot freshness before continuing, per `core/modes.md`. Do not silently relocate legacy task records; continue only when identity and approvals can be verified, otherwise ask for explicit migration.

A Spike ends in a decision; any POC requires a separate bounded scratch grant, and production delivery requires a new Feature/Bug task. Host and OS permissions remain authoritative; instructions are not runtime security controls.
