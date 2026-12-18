# AI Agent Workflow — Setup Coordinator

Version 1.2 | New projects | Copilot · Cursor · Claude Code · Codex

This is the internal setup procedure invoked by the public [README.md](README.md). It is a setup guide, not a runtime agent, skill, plugin or service. Do not install it into the project's always-on context. Keep this folder intact while setting up. The selected coding assistant remains the main agent during daily development.

## Goal

Create a small, project-owned configuration with shared rules, skills and technical agent roles. Support one repository, a monorepo, or several independent repositories. Generate only the selected areas and host entries. Three daily skills: `implement-feature` (quick, standard, extended; default standard), `fix-bug`, and read-only `explain-code` (simple or technical; default simple). Host invocation syntax may differ. No external SDLC plugin, mandatory state machine or synchronization service.

## 1. Start the conversation (read-only)

Ask the developer the following questions in small batches. If an answer is already supplied or can be established by safe read-only inspection, propose it for confirmation instead of asking again. Use the host's question interface if available, otherwise chat. Never invent repository facts, tools, model IDs or checks.

### Batch A — hosts and scope

1. Which coding assistants should be configured? GitHub Copilot (VS Code), Cursor, Claude Code, Codex, or any combination? Which installed version/harness/surface (desktop, CLI, VS Code integration) will you use? Do not infer that an extension and its standalone CLI have identical support.
2. Which technical areas should the AI manage: backend (BE), frontend (FE), SQL, Terraform, or a subset? Do you use another area? For each, choose AI-writable, reference-only or excluded. Default: only explicitly included areas, never assume all four.
3. Is the code in one Git root, a monorepo, or separate repositories? Which local folders map to the areas? Are the required repositories already cloned and accessible?
4. Which existing repository should be the workflow home? Prefer an included main application repository (often BE; FE for FE-only); confirm the choice. Will all daily workflows launch from this home or an approved workspace containing it?

If multiple repositories are required, read [setup/workspace.md](setup/workspace.md) and show the exact workspace layout/launch instructions for selected hosts. Ask the developer to open/create the workspace and grant only needed access before setup continues. A missing reference-only repository is a limitation; a missing required writable repository blocks the corresponding scope. Do not clone, change IDE settings, create workspace files or widen permissions without approval. If only a single area is chosen, do not generate the others.

### Batch B — inspect then confirm

Read [setup/shared-configuration.md](setup/shared-configuration.md), [setup/agents.md](setup/agents.md) and only the selected host guides below. Inspect manifests, folder structure, existing AGENTS/CLAUDE files, native config, source conventions, CI and Git status/remotes in each included root. Never read credential values. Present inferred answers and ask only unresolved questions:

- Per root: stack, architecture and approved company rules/skills; exact build, lint, test and validation commands; safe local environment and test policy (including whether new tests are allowed).
- Agent roster: one builder and independent reviewer per writable area; test runner, docs-sync and security-reviewer only where enabled. Who handles missing capabilities? Confirm FE alias (`ui` by default, or `fe` consistently).
- Model policy per selected host: default/inherit for builders where supported; preferred available model for supporting roles. Never assume Sonnet is available in Codex. Respect organization policy; request approval for material fallback.
- Delivery per root: Git provider, base branch, branch naming, local commit/push/MR policy. Optional approved Jira/GitLab/GitHub or internal MCP integrations; no secrets in project files. Decide task-note directory and whether notes may be committed.
- Shared configuration: existing sources to retain, canonical locations, host-native discovery or compatibility wrappers, and any capability blockers. No duplicate editable instruction bodies.

### Batch C — proposal and Stop 0

Show a concise proposal containing:

| Item | Proposed value |
|---|---|
| Hosts / versions | confirmed or pending validation |
| Roots / areas / access | alias, actual path, Git root, writable paths |
| Workflow home and launch route | explicit |
| Agents / models | by area and host |
| Rules / skills / tests | source, commands, permissions |
| Native entry points | one discovery route per host and skill |
| Delivery / notes | per-root policy and one notes location |
| File changes | create, retain, approved diffs; existing customizations |
| Limitations | missing roots, discovery/dispatch, test environment |

**Stop 0:** wait for explicit approval of the configuration and exact file changes. Approval covers setup files only. Do not edit application code, run a daily workflow, install packages/plugins, change global settings, commit, push or call external issue services during setup. Treat existing instruction conflicts as a reconciliation proposal, not an overwrite.

## 2. Load only the required modules

| Module | When to read |
|---|---|
| [setup/workspace.md](setup/workspace.md) | Always; workspace and repository mapping |
| [setup/shared-configuration.md](setup/shared-configuration.md) | Always; canonical sources and wrappers |
| [setup/agents.md](setup/agents.md) | Always; roster and role templates |
| [hosts/github-copilot.md](hosts/github-copilot.md) | Copilot selected |
| [hosts/cursor.md](hosts/cursor.md) | Cursor selected |
| [hosts/claude-code.md](hosts/claude-code.md) | Claude Code selected |
| [hosts/codex.md](hosts/codex.md) | Codex selected |
| [setup/validation.md](setup/validation.md) | Always; acceptance checks and maintenance |
| [templates/runtime/](templates/runtime/) | Copy approved runtime content; not setup instructions |

## 3. Generate approved files

Follow shared configuration and selected host guides. Copy the complete runtime skill directories and common workflow reference to the workflow home, including the hidden `.agents` directory; generate local AGENTS.md, scoped rules, useful technical skills, shared roles and native agent entries from confirmed facts. Resolve placeholders; do not leave guessed paths or commands. All runtime references must resolve to installed project files, not this setup package. Preserve existing approved policies. No role for excluded or reference-only areas (unless an explicitly read-only investigation role is approved).

Choose one discoverable entry per host and logical skill; reuse the same canonical body. If discovery/wrappers cannot be validated, stop that host's setup or offer the documented manual invocation fallback. Do not create duplicated copies silently. Re-running setup with unchanged answers should produce no substantive changes.

## 4. Validate and hand off

Follow [setup/validation.md](setup/validation.md). Report actual results and explicitly distinguish generated from runtime-verified. Give per-host startup and invocation examples, canonical files to customize, and any manual action. Do not claim native sub-agent dispatch, model choice or cross-root access unless observed. Ask the developer to review the diff and commit themselves.

## Daily use after setup

- Copilot / Cursor / Claude Code (when slash skills are discovered): `/implement-feature quick Add tooltip`, `/implement-feature standard APP-101`, `/implement-feature extended APP-102`, `/fix-bug APP-103`, `/explain-code simple How does login work?`, `/explain-code technical Trace login across FE and BE`.
- Codex: `$implement-feature quick Add tooltip`, `$implement-feature standard APP-101`, `$implement-feature extended APP-102`, `$fix-bug APP-103`, `$explain-code simple How does login work?`, `$explain-code technical Trace login across FE and BE` (or select the skill through the host UI).
- The main agent owns approvals, delegation and integrated verification for feature/bug work. `explain-code` is read-only and does not enter implementation, review or delivery gates. Technical agents remain scoped. Do not load this coordinator again for daily work.
