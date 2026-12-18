# `sdlc-work`: folder and workflow analysis

> Historical analysis of the pre-migration cross-platform skill snapshot. For the current Codex-native harness, see [Codex SDLC README](codex-sdlc/README.md). Some host adapter files are retained as historical references and are not active runtime dependencies.

This report explains the installed [`sdlc-work` skill](../.agents/skills/sdlc-work/SKILL.md), its subfolders, and the practical value of each part. It reflects the files in this workspace at the time of writing. It describes the workflow's instructions; actual behavior depends on the host, active permissions, explicit user instructions, and available evidence.

For a comparison of all four AI SDLC skills, see [AI SDLC skills summary](ai-sdlc-skills-summary.md).

## What `sdlc-work` is for

`sdlc-work` coordinates engineering tasks: delivering a **feature**, diagnosing and fixing a **bug**, or researching a bounded question in a **spike**. It helps the assistant decide what kind of work is requested, how much process is appropriate, what information is needed, how to verify the result, and when an independent review or human decision is required.

Its structure separates several questions:

1. **What is the task?** Feature, bug, or spike.
2. **How much rigor is needed?** Quick, Standard, or Extended.
3. **Who owns the current responsibility?** Intent, Spec, Architect, Developer, Reviewer, or Researcher.
4. **How should that responsibility be performed?** Reusable practices such as test planning or project-context loading.
5. **What can the current host actually do?** Host adapter and model-routing policy.

This separation is useful because a low-risk feature and a complex feature can follow the same general workflow at different depths, while a spike has a different outcome regardless of its risk level.

## Directory map

```text
sdlc-work/
├── SKILL.md                       # Coordinator: entry point and routing
├── config/
│   └── model-routing.json         # Central role, worker and host model policy
└── references/
    ├── core/                      # Task types, modes, runtime, model routing
    ├── workflows/                 # Feature, bug and spike sequences
    ├── roles/                     # Responsibilities, procedures and checklists
    ├── practices/                 # Shared methods used by multiple roles
    └── hosts/                     # Claude, Codex, Copilot and Cursor notes
```

This installed skill folder contains instructions and configuration. It does not contain the application's source code or the per-task artifacts. Depending on mode, task records can live separately under `.sdlc/changes/<task-id>/` in the selected task-home repository. The optional `.ai-sdlc/context/` project map is created or maintained by `sdlc-setup`, not by this skill.

## `SKILL.md`: the coordinator

[SKILL.md](../.agents/skills/sdlc-work/SKILL.md) is the entry point. It tells the assistant to inspect the request and repository, choose the task type and mode, load the appropriate workflow, run the applicable responsibilities, and collect verification and review evidence.

It also defines important boundaries:

- Preserve unrelated work and respect the host's actual permissions.
- Do not invent approvals, test results, reviewer independence, or model-selection evidence.
- Do not treat a spike as permission to implement production changes.
- Require a fresh independent Reviewer after authorized feature or bug code changes, and bind the review to a specific snapshot.
- Put the machine-readable `SDLC_ROUTE` line first in the final response.

**Benefit:** The user gets a consistent entry point without having to specify every internal role or procedure. The coordinator connects the folders and keeps the task within its authorized scope.

**Important distinction:** A role is a responsibility and instruction contract. It does not automatically mean a separate agent is launched for every stage. The skill has specific routing rules for Intent, Spec, and Architect when applicable, and a separate requirement for a fresh independent Reviewer after code changes. Actual dispatch depends on host support and evidence.

## `config/`: model and worker policy

### [`config/model-routing.json`](https://github.com/khanhtoanng/pirates-sdlc-plugins/blob/c97c41be088502b7b5d9741fcf691c8fd21666e5/plugins/ai-sdlc/config/model-routing.json)

This is the central configuration for role-model preferences, bounded worker profiles, host mappings, effort policy, and fallback behavior. The current file defines policies for Intent, Spec, and Architect; worker profiles for explorer, researcher, implementer, and verifier; and adapter mappings for Claude, Cursor, Copilot, and Codex.

The policy is a **request**, not proof that a particular model ran. The coordinator is expected to use host evidence when reporting an actual model or fallback. A bounded verifier is not a substitute for the required independent Reviewer.

**Benefit:** Model and host policy is centralized instead of copied into every role. This makes differences and fallback behavior easier to inspect and maintain.

**Codex example:** The current configuration marks the Claude-specific model mapping as unsupported for Codex. The [Codex adapter](../.agents/skills/sdlc-work/references/hosts/codex.md) describes using the parent-model fallback and reporting it honestly. This does not, by itself, prove which model or effort a particular run actually used.

## `references/core/`: rules shared by the workflow

These files define the basic contract that the coordinator follows.

| File | Responsibility | Practical benefit |
| --- | --- | --- |
| [`routing.md`](../.agents/skills/sdlc-work/references/core/routing.md) | Classifies the request as `feature`, `bug`, or `spike`. | Avoids treating research, new behavior, and defect repair as the same kind of task. |
| [`modes.md`](../.agents/skills/sdlc-work/references/core/modes.md) | Defines Quick, Standard, and Extended; task records; approval checkpoints; and resume rules. | Scales the workflow to risk and gives long-running work a consistent place to store state. |
| [`runtime.md`](../.agents/skills/sdlc-work/references/core/runtime.md) | Defines coordination invariants, scope, authority, snapshots, status vocabulary, and repair-cycle limits. | Reduces ambiguity about what is approved, what was observed, and whether evidence is still current. |
| [`model-routing.md`](../.agents/skills/sdlc-work/references/core/model-routing.md) | Explains how to interpret the central model policy, fallback, and host evidence. | Prevents a requested model or an agent's self-report from being mistaken for verified model selection. |

### Task type versus mode

The two choices are independent. For example, a small UI feature may be **feature / quick**, while a feature involving consequential data deletion might justify **feature / extended**. A spike is a task type, not a synonym for a risk level. `auto` means the skill selects a mode; it is not a separate mode.

### Mode comparison

| | Quick | Standard | Extended |
| --- | --- | --- | --- |
| Intended use | Clear, low-risk task with an established approach | Scoped work needing analysis or coordination | Material risk, high-impact uncertainty, or explicit request |
| Artifacts | None by default | Compact task record when continuity is needed | Stage artifacts and state in the canonical task directory |
| Human checkpoints | Material decisions or permission boundaries | Consequential decisions or permission boundaries | Approval of each applicable artifact revision |
| Code verification and independent review | Required for feature/bug changes | Required | Required as separate stages |

Less paperwork in Quick does not remove verification and review requirements. Host permissions and explicit user instructions remain authoritative in every mode.

## `references/workflows/`: paths for different tasks

| File | What it coordinates | Typical end result |
| --- | --- | --- |
| [`feature.md`](../.agents/skills/sdlc-work/references/workflows/feature.md) | Establishes the desired outcome and applicable acceptance criteria, plans when needed, implements, verifies, and reviews. | A feature ready for human merge/release review, or an explicit blocker/decision. |
| [`bug.md`](../.agents/skills/sdlc-work/references/workflows/bug.md) | Preserves the symptom and expected behavior, investigates the cause, plans and applies a fix, then verifies and reviews it. | A qualified fix outcome such as verified, partial, or unverified. |
| [`spike.md`](../.agents/skills/sdlc-work/references/workflows/spike.md) | Bounds a research question, investigates evidence and alternatives, and produces a decision. | A recommendation such as proceed, clarify, or stop—not a production implementation. |

**Benefit:** Each workflow defines the appropriate sequence and exit conditions. A bug fix should be supported by evidence about the original symptom; a spike should end with a decision instead of quietly becoming product work.

## `references/roles/`: who owns each responsibility

Role files contain purpose, entry conditions, procedures, checklists, outputs, and exit conditions. The actual role sequence varies by task and mode.

| Role file | Main question | Typical responsibility |
| --- | --- | --- |
| [`intent.md`](../.agents/skills/sdlc-work/references/roles/intent.md) | Why is this needed, for whom, and within what scope? | Defines the problem and intended outcome, distinguishing facts, assumptions, and unresolved decisions. |
| [`spec.md`](../.agents/skills/sdlc-work/references/roles/spec.md) | What observable behavior should result? | Defines acceptance criteria, verification examples, scope, and decisions. |
| [`architect.md`](../.agents/skills/sdlc-work/references/roles/architect.md) | How can the outcome be delivered safely? | Develops the technical approach, dependencies, delivery slices, test seams, and risks; diagnoses nontrivial bugs. |
| [`developer.md`](../.agents/skills/sdlc-work/references/roles/developer.md) | How is the approved change implemented and verified? | Makes scoped changes, integrates them, and runs appropriate checks. |
| [`reviewer.md`](../.agents/skills/sdlc-work/references/roles/reviewer.md) | Does the actual change meet the requirements without material problems? | Independently checks the identified snapshot, evidence, correctness, and risks; reports findings and verdict. |
| [`researcher.md`](../.agents/skills/sdlc-work/references/roles/researcher.md) | What is the best-supported answer to the bounded question? | Runs the spike investigation and prepares a decision. |

**Benefit:** Separating responsibilities makes it easier to notice gaps. For example, “the code builds” is Developer evidence, while the Reviewer checks whether the code and evidence actually support the requested outcome.

**Limit:** The role names are not proof of independence, model selection, or isolation. The coordinator must rely on host-generated evidence for those claims. In Codex, a reviewer instruction not to edit is not a separate read-only sandbox by itself.

## `references/practices/`: reusable methods

Practices define procedures that may be used by several roles. They are loaded as needed rather than all at once.

| File | Role | Benefit |
| --- | --- | --- |
| [`coverage.md`](../.agents/skills/sdlc-work/references/practices/coverage.md) | Classifies requirements, verification examples, decisions, deferrals, and rejections. | Helps avoid confusing a new product rule with a test case or expanding scope accidentally. |
| [`delegation.md`](../.agents/skills/sdlc-work/references/practices/delegation.md) | Defines when a bounded worker or parallel work is useful and how to hand it off. | Encourages delegation when it adds value, with clear scope and integration ownership. |
| [`discovery-interview.md`](../.agents/skills/sdlc-work/references/practices/discovery-interview.md) | Guides evidence-first questions about consequential decisions. | Reduces unnecessary questions while making unresolved product choices explicit. |
| [`integrations.md`](../.agents/skills/sdlc-work/references/practices/integrations.md) | Describes optional external integrations and their boundaries. | Prevents treating an optional tool as automatically installed, authorized, or necessary. |
| [`learning.md`](../.agents/skills/sdlc-work/references/practices/learning.md) | Defines evidence-scoped learning used by the separate `sdlc-reflect` skill. | Keeps retrospective proposals grounded and avoids automatic changes to process or memory. |
| [`progress.md`](../.agents/skills/sdlc-work/references/practices/progress.md) | Specifies concise status updates and dispatch-prompt reporting. | Makes role transitions and delegation visible to the user. |
| [`project-context.md`](../.agents/skills/sdlc-work/references/practices/project-context.md) | Explains how to use and validate an optional `.ai-sdlc/context/` map progressively. | Reuses navigation context without treating it as a fresh source of truth. |
| [`review.md`](../.agents/skills/sdlc-work/references/practices/review.md) | Covers human decisions and review handoffs. | Clarifies which decisions need a person and what evidence should be presented. |
| [`smallest-change.md`](../.agents/skills/sdlc-work/references/practices/smallest-change.md) | Guides the smallest complete solution. | Limits unrelated changes while preserving necessary callers, safeguards, and verification. |
| [`tdd.md`](../.agents/skills/sdlc-work/references/practices/tdd.md) | Defines built-in test-first work and exceptions. | Encourages a meaningful failing test before implementation when a real test seam exists. |
| [`workspace.md`](../.agents/skills/sdlc-work/references/practices/workspace.md) | Covers repository roots, worktrees, cross-root scope, and multi-repository coordination. | Avoids assuming that a visible repository is relevant or authorized for editing. |

The distinction between `practices/review.md` and `roles/reviewer.md` matters: the former concerns **human decisions and handoffs**, while the latter describes the **independent technical review**.

## `references/hosts/`: host-specific adaptation

| File | Host | Why it exists |
| --- | --- | --- |
| [`claude.md`](../.agents/skills/sdlc-work/references/hosts/claude.md) | Claude Code | Documents host-specific discovery, delegation, and model-routing considerations. |
| [`codex.md`](../.agents/skills/sdlc-work/references/hosts/codex.md) | Codex | Explains installation/discovery, workspace permissions, reviewer independence, and model fallback considerations. |
| [`copilot.md`](../.agents/skills/sdlc-work/references/hosts/copilot.md) | GitHub Copilot | Covers package discovery, invocation, delegation, evaluation, and model mapping. |
| [`cursor.md`](../.agents/skills/sdlc-work/references/hosts/cursor.md) | Cursor | Documents host-specific discovery and routing considerations. |

**Benefit:** The same SDLC intent can be adapted to different products without pretending that all hosts support the same tools or model identifiers. Configuration is not proof that a host capability is active; that requires runtime evidence.

## How the folders work together

Consider the request: **“Add a trip cover image, and use the default when none is uploaded.”**

1. **Coordinator — `SKILL.md`:** Inspect the request and relevant workspace, including existing image upload and save behavior.
2. **Core — `routing.md` and `modes.md`:** Classify it as a feature and select the smallest justified mode based on the actual scope and risk.
3. **Workflow — `feature.md`:** Determine which responsibilities apply and their order.
4. **Roles — Intent/Spec/Architect as needed:** Resolve consequential behavior and technical choices; reuse existing accepted patterns where possible. The configured stage route and host fallback govern model dispatch.
5. **Practices — `smallest-change.md` and `tdd.md`:** Reuse the existing upload path, select meaningful verification, and preserve existing permissions and data.
6. **Developer — `developer.md`:** Implement within the authorized repository and run relevant tests/build checks.
7. **Reviewer — `reviewer.md`:** Independently inspect the identified snapshot, including the implementation and evidence. A changed snapshot requires re-verification and review as directed by the workflow.
8. **Coordinator — `runtime.md` and `progress.md`:** Report the result, actual evidence, gaps, and any next action.

Not every step requires a separate document or a separate agent. In Quick mode, clearly settled Intent, Spec, and Architect work can be skipped; Developer and independent Reviewer responsibilities still apply after a feature or bug code change.

## Review and snapshot safeguards

The skill requires the coordinator to capture the relevant repository state before dispatching an independent Reviewer: HEAD, staged and unstaged differences, and relevant untracked paths/content. It calculates a SHA-256 digest for the review payload and checks it again after the handback. If the payload changes, that review is stale and cannot be treated as a pass for the new snapshot.

The Reviewer is expected to inspect the change and evidence independently and not delegate its review. If a distinct reviewer session cannot be verified, the skill directs the coordinator to report **INDEPENDENCE: NOT VERIFIED** and **REVIEW: PENDING**, rather than implying an independent pass occurred.

These mechanisms improve traceability; they do not guarantee a defect-free change. Review quality, test coverage, browser availability, backend availability, and human acceptance remain separate concerns.

## Records, approvals, and resuming

The canonical durable task location is:

```text
.sdlc/changes/<task-id>/
```

- **Quick:** no record by default; a requested durable record uses the canonical directory.
- **Standard:** a compact `task.md` is used when continuity is needed, such as a multi-repository or cross-session task.
- **Extended:** `state.json` and the applicable stage artifacts are required. Each applicable stage is presented for approval of its exact revision before the workflow moves on.

When resuming, the coordinator reloads the record, checks the exact stage and approval, and verifies that source and repository state have not made the prior evidence stale. A recorded approval is not blanket authorization for unrelated changes, deployment, merge, or other privileged actions.

## Benefits and trade-offs compared with a normal prompt

| Area | `sdlc-work` adds | Cost or limitation |
| --- | --- | --- |
| Scope | Explicit type, mode, roots, and authority | Extra intake can be unnecessary for a very small edit. |
| Design | Applicable role checklists and acceptance criteria | More stages can mean more time and decisions. |
| Verification | Test planning, evidence, independent review, and snapshot checks | Review can require repair cycles; missing tools limit what can be verified. |
| Continuity | Canonical task records and resume rules where needed | Records need accurate maintenance and can become stale. |
| Multi-host use | Host adapters and evidence-based model routing | A configured capability may be unavailable on a given host. |
| Risk control | Extended-stage approvals for consequential work | Approval checkpoints can interrupt flow; explicit user instructions and host policy still control authority. |

A normal prompt can still produce careful work, tests, and review. `sdlc-work` supplies an explicit, repeatable process; it is not proof that the result is better, cheaper, faster, or defect-free. No controlled performance or cost comparison was performed for this report.

## Where to look first

- **“Why did it choose this task type?”** Read [`core/routing.md`](../.agents/skills/sdlc-work/references/core/routing.md).
- **“Why did it choose this mode or ask for approval?”** Read [`core/modes.md`](../.agents/skills/sdlc-work/references/core/modes.md) and the relevant state/artifact.
- **“Why did it use or skip a role?”** Read the selected file in [`references/workflows/`](../.agents/skills/sdlc-work/references/workflows/).
- **“What should a role produce?”** Read that role's file in [`references/roles/`](../.agents/skills/sdlc-work/references/roles/).
- **“Why did it delegate or not delegate?”** Read [`practices/delegation.md`](../.agents/skills/sdlc-work/references/practices/delegation.md) and [`core/model-routing.md`](../.agents/skills/sdlc-work/references/core/model-routing.md).
- **“Why does Codex behave differently from another host?”** Read [`hosts/codex.md`](../.agents/skills/sdlc-work/references/hosts/codex.md) and [`config/model-routing.json`](https://github.com/khanhtoanng/pirates-sdlc-plugins/blob/c97c41be088502b7b5d9741fcf691c8fd21666e5/plugins/ai-sdlc/config/model-routing.json).
- **“Why are tests or review pending?”** Read [`practices/tdd.md`](../.agents/skills/sdlc-work/references/practices/tdd.md), [`roles/reviewer.md`](../.agents/skills/sdlc-work/references/roles/reviewer.md), and the reported verification evidence.
