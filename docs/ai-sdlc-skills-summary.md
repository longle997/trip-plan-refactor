# AI SDLC skills: summary and comparison with normal prompts

This document analyzes the four local skills installed in `.agents/skills`: **sdlc-setup**, **sdlc-work**, **sdlc-doctor**, and **sdlc-reflect**. It describes the instructions in the current workspace and uses examples from this conversation. It is not a benchmark: no controlled comparison of speed, cost, or defect rates was performed.

A *normal prompt* means asking the assistant to perform the task without explicitly invoking one of these four skills. A normal prompt can still lead to repository inspection, tests, questions, and review, depending on the assistant, environment, project instructions, and the prompt itself. The distinction is that a skill supplies an explicit reusable workflow and evidence requirements.

## At a glance

| Skill | Main purpose | When to use it | Typical output |
| --- | --- | --- | --- |
| [sdlc-setup](../.agents/skills/sdlc-setup/SKILL.md) | Understand or prepare the workspace for the SDLC workflow. | Starting in a new repository, mapping a multi-repository workspace, or configuring supported hosts. | Repository and host readiness report; optionally an approved context map or configuration proposal. |
| [sdlc-work](../.agents/skills/sdlc-work/SKILL.md) | Coordinate a feature, bug fix, or bounded research task. | Implementing or diagnosing engineering work where scope, verification, and review matter. | Implemented and verified change with a review handback, or a bounded research decision. |
| [sdlc-doctor](../.agents/skills/sdlc-doctor/SKILL.md) | Diagnose the SDLC installation and host integration. | Skills are not discovered, instructions conflict, workspace roots are unclear, or reviewer delegation is uncertain. | Host-by-host diagnosis, evidence, issues, and proposed next actions. |
| [sdlc-reflect](../.agents/skills/sdlc-reflect/SKILL.md) | Learn from evidence after a completed task. | You explicitly want to identify durable improvements after a run. | Accepted, rejected, and backlog improvement proposals with evidence and validation ideas. |

A practical sequence is **setup → work → reflect**, with **doctor** used when the toolchain or workflow itself behaves unexpectedly. These are entry points, not mandatory stages for every task.

## 1. sdlc-setup

### What it does

It inspects repositories, project instructions, permissions, existing changes, build and test setup, and host readiness. Its three entry points differ:

- **`inspect`** reports what it finds and is read-only.
- **`map`** proposes a small, source-backed `.ai-sdlc/context/` bundle and waits for explicit approval before creating or updating it.
- **`configure`** proposes workspace or instruction changes and follows an approval-first process.

The context bundle is a navigation aid rather than a replacement for current source code. Its manifest records source identity and freshness when possible. The skill avoids copying the entire SDLC runtime into a repository and avoids overwriting manually maintained files.

### Compared with a normal prompt

A request such as “explain this repo” may produce a useful ad hoc summary. `sdlc-setup` adds a defined inspection scope, root and permission distinctions, freshness metadata, and explicit boundaries around proposed writes. That makes it more useful when context will be reused or several repositories and hosts are involved. For a one-off question about a known file, the workflow can be unnecessary overhead.

### Example prompts

```text
$sdlc-setup inspect
$sdlc-setup map
$sdlc-setup inspect /path/to/repo codex
```

### Limitations

The generated map can become stale as files change. Later tasks must verify relevant live sources. An inspection report does not prove every host actually loaded every instruction or grant permission to modify a root.

## 2. sdlc-work

### What it does

It selects a task type and an independent depth of process:

- **Feature:** intentionally add or change behavior.
- **Bug:** investigate and repair behavior that violates an expected contract.
- **Spike:** answer a bounded research or feasibility question; production implementation is a separate task.

| Mode | Best fit | What changes |
| --- | --- | --- |
| **Quick** | Clear, low-risk work with an established approach. | Minimal ceremony; normally no durable task record or separate planning artifacts. Implementation, verification, and independent review still apply. |
| **Standard** | Normal scoped work needing some analysis or coordination. | Runs applicable responsibilities such as intent, specification, or architecture when needed. A compact task record is created when continuity is needed. |
| **Extended** | Material high risk, consequential uncertainty, or explicit Extended request. | Each applicable stage has an artifact and an approval checkpoint for its exact revision. State and artifacts live under `.sdlc/changes/<task-id>/`. |

`auto` chooses a mode; it is not a fourth mode. Feature and bug code changes require a fresh independent Reviewer for the exact reviewed snapshot. The workflow also calls for test-first development where a meaningful seam exists, explicit handling of verification gaps, preservation of unrelated changes, and an honest report when review or model routing cannot be verified.

### Compared with a normal prompt

A normal “add this feature” prompt can be faster for a tiny, obvious change and may still receive excellent tests. `sdlc-work` makes routing, risk assessment, task ownership, review independence, and evidence explicit. It is especially useful for changes with several affected components, ambiguous behavior, shared data, or a need to resume later.

The trade-off is more process and potentially more time, output, and model/tool usage. Extended mode can require several approval turns. Independent review may uncover issues that need repair and another review. Actual latency and cost depend on the host and task; this conversation does not establish numerical differences.

The skills' instructions do not override the user's explicit instructions or host permissions. A requested reviewer or model is not evidence that it actually ran; the host must support and verify the relevant route. An AI review pass is not human acceptance, merge, deployment, or proof of correctness.

### Example prompts

```text
$sdlc-work quick add a help icon to the date field
$sdlc-work bug fix the error when saving an empty trip
$sdlc-work spike assess offline support
$sdlc-work extended add a shared-trip deletion flow
$sdlc-work resume <task-id>
```

Use a concise normal prompt for a simple local edit if a formal route and review are not valuable. Use `sdlc-work` when you want the workflow and its evidence explicitly applied; state constraints or a preferred mode in the request.

## 3. sdlc-doctor

### What it does

It diagnoses whether the installed workflow and host integration are working as expected. It checks plugin and skill discovery, workspace boundaries, instruction conflicts, older SDLC definitions, path and configuration problems, and whether an independent reviewer can actually be invoked on an identifiable snapshot. It distinguishes verified behavior from static or synthetic checks.

It is inspection-first: a proposed migration or repair is a separate approved change, and old files are not silently removed.

### Compared with a normal prompt

“Why isn't this skill working?” may lead to a useful diagnosis, but the skill supplies a repeatable host and reviewer checklist and asks for evidence rather than treating configuration files as proof of runtime behavior. It is especially valuable when working across Claude Code, Cursor, Codex, or GitHub Copilot, or when migrating from an older setup. It is unnecessary for an ordinary application bug unrelated to the SDLC tooling.

### Example prompts

```text
$sdlc-doctor codex
$sdlc-doctor all /path/to/workspace
```

### Limitations

A valid configuration or passing static validator does not prove runtime discovery, instruction loading, model selection, sandbox enforcement, or reviewer independence. The report should mark unavailable evidence accordingly.

## 4. sdlc-reflect

### What it does

After an explicitly selected completed task or run, it examines available evidence such as task records, test results, review findings, and corrections. It proposes improvements that are durable and appropriately scoped, classifying ideas as **Accepted**, **Rejected**, or **Backlog**. Accepted ideas include a proposed change, an enforcement layer, and a way to validate it.

If no task or record is supplied, it uses only evidence in the current conversation and states that limitation. It does not automatically edit instructions, create task records, change model routing, run experiments, or create persistent memory.

### Compared with a normal prompt

A normal “what went well and badly?” can give a quick retrospective. `sdlc-reflect` places more emphasis on specific evidence, recurrence, scope, and a proposed validation method. This helps distinguish a durable process problem from a one-off inconvenience. The trade-off is that it is less useful without records or a clearly selected run, and it stops at proposals rather than applying fixes.

### Example prompts

```text
$sdlc-reflect <completed-task-id>
$sdlc-reflect <task-record-path> <relevant-evidence-path>
```

## Cross-cutting comparison

| Dimension | With an applicable SDLC skill | Normal prompt without an explicitly invoked SDLC skill |
| --- | --- | --- |
| Context | Uses a defined workflow and relevant project sources; setup can create an approved context map. | The assistant decides what to inspect from the prompt and other applicable instructions. |
| Scope and permissions | Explicitly distinguishes task scope, readable roots, and authorized writes. | Good assistants should still respect permissions; the process depends on the prompt and environment. |
| Verification | `sdlc-work` asks for suitable verification and evidence; feature/bug code changes require independent review for an AI pass. | Tests and review may be performed, but are not required by these skills unless invoked or otherwise applicable. |
| Approvals | Setup mapping/configuration and Extended work have specified checkpoints. | Approval behavior depends on the task, user instructions, and host permission policy. |
| Persistence | Quick normally creates no task record; Standard records when continuity is needed; Extended records stages and approvals. | Records are created when requested or otherwise needed; there is no SDLC-specific record by default. |
| Follow-up learning | `sdlc-reflect` provides an opt-in evidence-based proposal workflow. | A retrospective can be requested in ordinary language, with less prescribed structure. |
| Overhead | More structured handoffs and potentially additional tool calls or review cycles. | Often less ceremony, particularly for a small, well-specified change. |
| Guarantee | Defines a process and evidence standards; it cannot guarantee correct code, available tools, or verified deployment. | Also cannot guarantee correctness; outcome depends on execution and verification. |

## What we observed in this workspace

These are examples from this conversation and the local record, not a comprehensive audit of every run:

1. **Independent review found concrete issues.** During the trip-removal work, reviewers identified risks involving deletion and recreation of the sample trip. The [remove-trip task record](../.sdlc/changes/remove-trip/state.json) records a remaining stale-dialog/rebase concern and a `needs_decision` review state at that point. This record is historical evidence; it does not by itself establish the current status of that code.
2. **Review improved a small UI change.** For fixed-column icons, reviewers identified possible heading overlap. Table widths were adjusted, checks rerun, and a later independent review reported no blocking code finding. Browser layout was still unverified.
3. **Passing automated checks had limits.** The selected design was implemented and tests/build passed, but the environment could not bind the local server port. [design-qa.md](../design-qa.md) records visual comparison as blocked. A successful build is not evidence that the rendered interface matches the mockup.
4. **The mode affected interaction.** Trip removal was initially routed to Extended because deletion could affect shared data. The user subsequently requested direct implementation without separate specification and plan stages; that instruction was recorded in the task state. The workflow later stopped at its review-repair limit with a remaining finding.
5. **The four skills were not all exercised here.** The conversation provides substantial examples of `sdlc-work`; it does not establish that `sdlc-setup`, `sdlc-doctor`, or `sdlc-reflect` were invoked and completed during these turns. Their descriptions above are based on their installed instructions.

## Choosing a prompt

- **Use a normal prompt** for a quick, reversible change when you do not need formal routing or an independent review handback. Example: “Change this button label to ‘Save’.”
- **Use `sdlc-work quick`** for a bounded change when you want implementation, verification, and independent review with minimal ceremony.
- **Use `sdlc-work standard`** when the change spans components or needs a meaningful design and test discussion.
- **Use `sdlc-work extended`** when staged decisions and reviewable approval points are important, such as a consequential data or security change.
- **Use `sdlc-setup`** to inspect or prepare a workspace; use **`sdlc-doctor`** to investigate a workflow or host problem.
- **Use `sdlc-reflect`** after a completed run when you want evidence-based improvement proposals, and then request a separate implementation if you want to adopt them.

You can make either style more effective by specifying the desired result, affected area, constraints, and how you want it verified. The skill adds a reusable process; a clear request still determines the goal.
