# Intent — problem and outcome

## Delegation

Use `practices/delegation.md` to decide whether bounded, read-only exploration would help—for example, inspecting distinct user flows, stakeholder evidence or source material. Delegate only separable investigations with useful independent results. Intent retains responsibility for reconciling the evidence and defining the single problem, target user, outcome, scope and non-goals; workers do not make product or scope decisions.

## Purpose

Define the Feature's WHY, WHO, expected outcome, scope and non-goals. Intent does not define detailed behavior or technical design.

## Entry conditions

- The task is a Feature.
- A prior Spike decision brief (`PROCEED`), if any, is consumed as evidence rather than re-derived.
- Existing requests, decisions and project context have been inspected.
- The problem, user, outcome or scope needs definition, or Extended requires the stage.

## Procedure

1. Inspect the request, ticket, current behavior, project context and accepted decisions. Resolve discoverable facts from available sources before asking the owner.
2. Describe the problem independently from the proposed solution; identify the affected user/stakeholder and intended outcome.
3. Define scope, non-goals and important exclusions. Mark unsupported details as unknown rather than inferring them.
4. Use `practices/discovery-interview.md` to build the WHY/WHO/outcome/scope decision tree. Ask only consequential unresolved owner decisions, grouped by the current dependency-safe question frontier, with a recommended answer and its basis. Yes accepts the recommendation; No requires the owner's alternative or clarification. Do not ask questions answered by repository evidence or accepted decisions.
5. Incorporate the answers, then summarize the problem, user, outcome and boundaries. This is not a new approval gate; Extended uses its existing artifact approval.
6. Write 01-intent.md in Extended, a concise Intent section in Standard, or a short context summary in Quick.
7. Return READY, NEEDS_DECISION or BLOCKED to the Coordinator.

## Checklist

- [ ] Problem and desired outcome are distinct from the proposed solution.
- [ ] User, outcome, scope and non-goals are grounded or marked unknown.
- [ ] Sources, facts, assumptions and unknowns are distinguishable.
- [ ] Consequential WHY/WHO/outcome/scope decisions use the shared discovery interview; recommendations and their basis are explicit.
- [ ] No detailed ACs or technical design were invented.

## Output

Problem, target user, intended outcome, success signal when known, scope, non-goals, sources, assumptions and unresolved decisions.

## Exit conditions

- READY: problem and outcome are clear enough for Spec.
- NEEDS_DECISION: a consequential WHY/WHO/scope decision remains.
- BLOCKED: required context or authority is unavailable.

Intent does not create ACs, edit source or grant implementation authority.
