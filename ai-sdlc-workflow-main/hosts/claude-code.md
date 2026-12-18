# Claude Code setup

Load only if selected. Confirm Claude Code version, local CLI/desktop or IDE integration, and organization policy. Do not assume the standalone CLI and VS Code Claude harness have identical discovery. Use the workflow home as primary working directory and native added-directory access for required sibling roots.

| Component | Native location / approach |
|---|---|
| Standing rules | AGENTS.md if supported by current Project instructions setting; otherwise CLAUDE.md import |
| Scoped rules (optional) | .claude/rules/ thin pointers with verified paths |
| Custom subagents | .claude/agents/<name>.md |
| Daily skills | .claude/skills/<name>/SKILL.md thin entries unless canonical discovery verified |

Recent Claude Code versions support native AGENTS.md reading subject to settings/version. A portable fallback is a `CLAUDE.md` beside AGENTS.md containing `@AGENTS.md`, plus genuine Claude-specific guidance only. Preserve existing CLAUDE.md, resolve conflicts explicitly, and verify the file was loaded. Do not duplicate the instructions. For additional directories, explicitly read their AGENTS.md; directory access alone does not load all local guidance. Avoid global changes to settings, memory plugins or permissions without separate approval.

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

Choose supported `model` and `tools` metadata only after checking installed Claude Code. Use read-only tool access for code reviewers where supported; test-runner may execute approved local tests but not edit production files. Do not use broad tool allowlists that bypass normal approval. No automatic permission mode changes.

### Skills

Use native .claude/skills wrappers when required. For all three daily skills include `disable-model-invocation: true` in the native wrapper's YAML. Forward original request/level, explicitly load canonical SKILL.md and resolve references from its directory; do not fork the entire workflow into a subagent. Claude Code may use `$ARGUMENTS` substitution in native skills; preserve arguments when generating the wrapper. Avoid redundant .claude/commands definitions. Technical skills may be loaded explicitly by assigned workers from target root.

### Multi-repository launch (example)

From the workflow-home repository, developer runs (only include approved directories):

```sh
claude --add-dir ../project-fe --add-dir ../project-sql --add-dir ../project-terraform
```

Confirm CLI help supports flags and directories resolve. The developer grants directory access explicitly; keep actual permissions least privilege and reference-only roots protected. If only BE is selected, launch `claude` at BE root. In IDE/desktop use the native project/added-directory mechanism. No mandatory workspace file for CLI. Invoke `/implement-feature extended APP-101` or `/fix-bug APP-102`, or `/explain-code simple How does login work?` / `/explain-code technical Trace login` after discovery. If not discovered, request explicit reading of canonical skill. Test actual distinct reviewer dispatch via native agent interface.

### Validate

Inspect `/agents` or current native subagent interface, skill menu, and `/context all` or equivalent context reporting. Follow setup/validation.md; check current root and added directory guidance separately. Never claim verified dispatch or model from a self-reported summary.

Official references (checked 2026-12-08):
- https://code.claude.com/docs/en/memory
- https://code.claude.com/docs/en/skills
- https://code.claude.com/docs/en/sub-agents
- https://code.claude.com/docs/en/settings
