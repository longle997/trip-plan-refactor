# Cursor setup

Load only if selected. Confirm installed Cursor version and whether editor or CLI is used. Cursor's prior documentation URLs redirected to a newer product documentation site during review; these legacy Cursor paths are candidates, not verified guarantees for every version. Use the installed customization settings and safe discovery checks as authority. Do not install a new product or migrate the user automatically.

| Component | Candidate native location / approach |
|---|---|
| Standing rules | repository AGENTS.md, validate scope/discovery |
| Scoped rules (optional) | .cursor/rules/<area>.mdc |
| Custom subagents | .cursor/agents/<name>.md |
| Daily skills | .agents/skills if discovered; otherwise .cursor/skills/<name>/SKILL.md |

Use AGENTS.md for standing rules and explicit target-root rule loading. Optional `.mdc` scoped wrapper may use supported glob metadata and `alwaysApply: false`; verify actual glob behavior. Wrapper should only load the target root's canonical rule, not duplicate the rule body. If imports from other coding tools are enabled, check for duplicate registrations and cross-root instruction leakage. Do not change user/global settings without approval.

### Native agent example (validate format)

```markdown
---
name: be
description: Implements approved backend changes in the assigned repository.
---
Read the canonical role at <workflow home>/.agents/roles/be.md before acting.
Read the delegated target root's AGENTS.md and applicable rules and skills.
Stop if access or instructions are missing. Follow assigned write boundaries.
```

Use supported native read-only and model metadata if available; otherwise disclose limits. Validate custom agent discovery and actual subagent dispatch. Do not equate a markdown rule or agent persona with a spawned independent session.

### Skills and launch

Try native canonical discovery of `.agents/skills`; if unavailable, generate thin `.cursor/skills` entries using setup/shared-configuration.md. Do not register an identical `.cursor/commands` entry unless skills are unsupported and a command-only fallback is explicitly approved. Ensure one visible entry per skill, manual invocation policy when supported, and explicit-invocation guard in canonical body. Open confirmed workspace with workflow home and all needed roots; verify actual access in Cursor and the chosen local session. Type `/implement-feature quick Add tooltip` or select the skill and give the level/request; `/fix-bug APP-102`; `/explain-code simple How does login work?` or `/explain-code technical Trace login`. For unsupported native discovery use explicit canonical file-based invocation. If cross-root dispatch is unsupported, use scoped sessions and handoffs.

### Validate

Use installed Cursor's customization/agent settings and observe actual file loading and dispatch. Run the read-only dry run from setup/validation.md. Record native paths as pending until confirmed. Do not assume agent configuration works because the directory exists.

References (checked 2026-12-08):
- https://cursor.com/changelog/2-4 (skills and subagents announcement)
- https://cursor.com/blog/agent-best-practices (rules and skills concepts)
- https://cursor.com/docs/context/skills (legacy URL, redirects; verify installed product)
- https://cursor.com/docs/context/subagents (legacy URL, redirects; verify installed product)
