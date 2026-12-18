# Delegation and safe parallel work

Roles are instruction contracts, not native subagent declarations. The role owner chooses inline work or bounded delegation; the Coordinator must not create one worker per SDLC stage. A claimed dispatch is not evidence: verify that the host actually started the worker and returned its result.

## Dispatch decision

Delegate only when the result is independently useful and isolation, expertise or parallel progress creates more value than worker startup, context transfer and integration cost.

**Delegate when:**
- Investigation spans independent modules, repositories, sources or alternatives.
- A specialist or genuinely fresh context is materially useful.
- A bounded implementation slice has accepted scope, clear dependencies and an exclusive write boundary.
- The parent can integrate the result without rereading a large raw transcript.

**Stay inline when:**
- The task is small, sequential, tightly coupled or depends on shared mutable state.
- The worker would need nearly all of the parent's context.
- The result is trivial to verify or cheaper to produce directly.
- The host cannot provide real dispatch, required model selection or safe isolation.

Do not optimize for worker count or elapsed time alone. Compare expected value with worker startup, additional tokens, handoff and integration work. When the value is unclear, stay inline.

## Native role selection

Select the native role in `.codex/agents/` matching the bounded task: `intent`, `spec`, `architect`, `developer`, `reviewer`, or `researcher`. Apply `references/core/model-routing.md`: optional model and effort settings belong to the agent TOML and default to the host/session when omitted. Request the role through the host only when it is actually available, and verify dispatch, model selection and permissions from host-generated evidence. If dispatch or model selection is unavailable, stay inline only when safe and report the actual route; never silently claim a different model.

A narrow verifier may check evidence but never replaces the mandatory fresh independent Reviewer. Reviewer must inspect the integrated snapshot itself and must not delegate its verdict.

## Worker contract

Every dispatch must include:

- Objective and expected independently useful result.
- Task ID, accepted revision, relevant source snapshot and upstream decisions.
- Relevant paths/symbols and exact references; do not send the full project map or chat history.
- Dependencies, constraints, allowed roots/paths and permissions.
- Expected output shape, evidence required and return/handoff format.

For implementation, also include accepted task/AC IDs, exclusive write boundary, baseline, test seam and exact verification expected. A worker cannot change scope, ACs, dependencies, approvals or permissions.

Return concise findings with source paths, symbols, test commands and unresolved uncertainty. Do not return raw transcripts or broad file dumps unless explicitly required. The parent checks worker claims against the live snapshot and owns synthesis, integration, verification and stage completion.

## Role ownership

- **Coordinator:** may delegate bounded read-only discovery; retains classification, risk, authority, task state, gates and stage transitions.
- **Intent / Spec / Architect / Researcher:** may delegate bounded read-only investigation; retain their canonical decision/artifact.
- **Developer:** owns actual dispatch and validates approved scope, write ownership, dependencies and isolation before parallel writes. It owns integration and complete verification.
- **Reviewer:** mandatory fresh, read-only independent context after authorized Feature/Bug code changes. It must not delegate.

## When parallel work is safe

Architect owns the logical delivery graph. Developer validates operational independence immediately before dispatch.

- Prefer isolated worktrees when supported.
- In a shared worktree, parallelize only demonstrably disjoint paths and shared resources.
- Run serially for shared files, migrations, schema/API contracts still being decided, common fixtures/configuration, generated outputs or Git/index contention.
- Stop affected dispatch when a missing dependency or conflict appears. Route a material plan change through Coordinator and Architect; Extended requires approval of the revised plan.
- Integrate deliberately, run cross-slice/regression checks, capture the final snapshot and then request independent review.

## Independent Reviewer requirement

After any authorized Feature/Bug source-code change, a genuinely fresh Reviewer must independently inspect the exact integrated snapshot. Reviewer is read-only and must not delegate. A worker verifier, Developer check or self-review never replaces this gate.

Quick payload: the Reviewer is still a fresh, separate subagent and the verdict contract is unchanged, but the Coordinator sends only the accepted AC/symptom, the hash-pinned diff, Developer evidence, exclusions and the verdict contract (`roles/reviewer.md` Finding severity, Output, Exit conditions), omitting the project-context bundle and full procedure. Standard and Extended send the full role instructions.

## Evidence and safety

Record actual worker start/return, selected native role/model, fallback status and evidence reference when the host exposes them. If not exposed, mark `not_verified`; never infer dispatch, model selection or isolation from a prompt. Native role profiles and Markdown instructions are not security boundaries. Host permissions remain authoritative.
