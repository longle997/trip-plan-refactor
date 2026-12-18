# GitHub Copilot — VS Code setup

Load only if selected. Confirm VS Code version, Copilot harness and session surface; the older Local harness has different discovery rules and is deprecated. The Agents window does not currently support multi-root sessions, so use an approved local chat/session with verified multi-root access or scoped sessions. Do not assume cloud agents can access sibling local repos.

| Component | Native location / approach |
|---|---|
| Standing rules | repository AGENTS.md |
| Scoped rules (optional) | .github/instructions/<area>.instructions.md |
| Custom agents | .github/agents/<name>.agent.md in workflow home, if discovered |
| Daily skills | .github/skills/<name>/SKILL.md when native canonical discovery is absent |

Use shared AGENTS.md as the behavioral authority. Add scoped instructions only when necessary; frontmatter `applyTo` must match confirmed paths and the body must explicitly read the canonical detailed rule in the target root. Keep existing .github/copilot-instructions.md content; reconcile conflicts with approval. Do not copy all canonical content into it.

### Native agent example

```markdown
---
name: be
description: Implements approved backend changes in the assigned repository.
---
Read the canonical role at <workflow home>/.agents/roles/be.md before acting.
Read the delegated target root's AGENTS.md and applicable rules and skills.
Stop if access or instructions are missing. Follow assigned write boundaries.
```

Replace placeholders with confirmed paths. Generate one file per enabled role; use native model and tool fields only after validating available identifiers. Use the documented read-only tool selection for reviewers where possible. Ensure a real distinct subagent invocation, not selecting a role for the main agent.

### Skills

The current Copilot harness documents .github/skills as the native project location. Older Local sessions also discover .agents/skills. Prefer canonical discovery if observed; otherwise use the thin wrapper from setup/shared-configuration.md under .github/skills. Generate a wrapper for each of the three daily skills if required, keeping manual invocation and host-supported disable-model-invocation setting where verified. Do not create legacy prompt files by default; newer Copilot harness sessions do not load them. Reconcile duplicates across roots and imported host locations. Preserve original user arguments in wrapper execution. Technical skills may be explicitly read from their target root, avoiding unnecessary registrations.

### Workspace / invocation

Use the confirmed multi-root .code-workspace (or one repository). Ensure workflow home is included and native agent/skill discovery works. If a surface cannot access all required roots, switch to a supported local surface or use approved scoped sessions. Type `/implement-feature standard APP-101` or select the discovered skill and supply the arguments; `/fix-bug APP-102` for defects; `/explain-code simple How does login work?` or `/explain-code technical Trace login` for read-only explanations. Fallback: explicitly ask the main agent to read the canonical SKILL.md and follow it with the given request. This fallback does not waive independent review for code changes or permit writes during explanations.

### Validate

Use the native customization/skill UI; verify actual skill load, canonical references, distinct dispatch, root access and permission/model behavior. Read setup/validation.md for the dry-run checklist.

Official references (checked 2026-12-08):
- https://code.visualstudio.com/docs/agents/reference/agent-skills-reference
- https://code.visualstudio.com/docs/agents/reference/custom-agent-file-reference
- https://code.visualstudio.com/docs/agents/reference/custom-instructions-reference
- https://code.visualstudio.com/docs/agent-customization/migrate-customizations
- https://code.visualstudio.com/docs/agents/run/agents-window
