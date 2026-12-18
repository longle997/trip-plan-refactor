# Codex setup

Load only if selected. Confirm Codex CLI, app or IDE integration, installed version, custom-agent support and organization policy. Use the workflow home as the main working directory. Codex can load `.agents/skills` from the current repository's directory hierarchy; do not assume a sibling repository's skills are automatically discovered when added as a directory.

| Component | Native location / approach |
|---|---|
| Standing rules | AGENTS.md |
| Detailed rules | shared .agents/rules, explicitly loaded; do not confuse Codex command approval rules with coding standards |
| Custom agents | .codex/agents/<name>.toml (when supported) |
| Daily skills | canonical .agents/skills/<name>/SKILL.md |
| Manual-only skill policy | skill-local agents/openai.yaml (when supported) |

Do not generate duplicate Codex skill wrappers. Preserve existing AGENTS.md and nested guidance. Read each target root's instructions explicitly. Check for duplicate names from personal/admin skill directories, other workspace roots and VS Code integration; do not alter global files without approval.

### Native custom agent example

```toml
name = "be"
description = "Implements approved backend changes in the assigned repository."
developer_instructions = """
Read the canonical role at <workflow home>/.agents/roles/be.md before acting.
Read the delegated target root's AGENTS.md and applicable rules and skills.
Stop if access or instructions are missing. Follow assigned write boundaries.
"""
```

Replace placeholders with verified scope. Generate one TOML file per enabled role. Omit model override for inherited/default behavior where appropriate; use only confirmed model and reasoning-effort values. Do not use Claude model aliases such as Sonnet in Codex. Verify supported sandbox/agent fields if using a read-only reviewer; never loosen host sandbox to enable dispatch. If custom agent dispatch unavailable, offer an independent fresh session or human reviewer, explicitly record limitation.

### Manual workflow activation

For each daily canonical skill, if Codex supports skill-local `agents/openai.yaml`, generate:

```yaml
policy:
  allow_implicit_invocation: false
```

This controls implicit invocation on supported Codex versions; canonical skill also requires explicit user invocation. Do not add unrelated plugin metadata. When a host cannot enforce manual-only discovery, disclose and preserve explicit-invocation guard and all approval gates.

### Multi-repository launch (example)

Developer runs from workflow home (only include writable directories approved for the session):

```sh
codex --add-dir ../project-fe --add-dir ../project-sql --add-dir ../project-terraform
```

`--add-dir` grants additional write access under supported CLI sandbox policies; do not pass reference-only roots unless the actual permission configuration keeps them read-only or developer separately approves write access. Inspect CLI help and sandbox, use least privilege. If no safe way to include a root, use a separate approved session or manual handoff. In Codex app/IDE, use supported project/directory controls and validate that the selected session has access. Do not assume cloud environments share local sibling folders. Never disable approval/sandbox as a workaround.

Invoke native skills as `$implement-feature quick Add tooltip`, `$implement-feature standard APP-101`, `$implement-feature extended APP-102`, `$fix-bug APP-103`, `$explain-code simple How does login work?` or `$explain-code technical Trace login`, or select from the native skill UI. These are prompts, not shell commands. If skill discovery fails, explicitly read canonical file and apply it in main session; do not pretend slash commands are native Codex skills.

### Validate

Inspect native skill discovery and actual subagent events; verify native TOML parse and role reading, sandbox scope and model configuration, and check canonical references. Use setup/validation.md dry run. Added directory access is not proof that nested AGENTS.md or technical skills were loaded.

Official references (checked 2026-12-08; older URLs may redirect):
- https://developers.openai.com/codex/skills
- https://developers.openai.com/codex/subagents
- https://developers.openai.com/codex/guides/agents-md
- https://developers.openai.com/codex/cli/reference
