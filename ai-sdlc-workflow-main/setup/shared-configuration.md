# Shared configuration — one source of truth

Read during setup. Share behavior, not native host metadata. Project-specific instructions stay versioned with the project. There is no manual sync of full rule, skill or role bodies and no mandatory sync script.

## Installed layout (example: BE home plus FE)

```text
project-be/
  AGENTS.md                           # home map + BE standing rules
  .agents/
    rules/architecture.md             # BE detailed rule (if needed)
    roles/be.md                       # canonical role
    roles/be-code-reviewer.md
    roles/ui.md                       # shared roles for other included roots
    roles/ui-code-reviewer.md
    workflow/shared.md                # shared quality, delivery, continuation
    skills/implement-feature/SKILL.md
    skills/implement-feature/references/quick.md
    skills/implement-feature/references/standard.md
    skills/implement-feature/references/extended.md
    skills/fix-bug/SKILL.md
    skills/explain-code/SKILL.md
    skills/be-run-tests/SKILL.md        # only if recurring and enabled
  .github/agents/                     # only if Copilot selected
  .github/skills/                     # thin entries when required
  .cursor/agents/                     # only if Cursor selected and supported
  .claude/agents/                     # only if Claude Code selected
  .claude/skills/                     # thin entries when required
  .codex/agents/                      # only if Codex custom agents supported
  CLAUDE.md                           # optional compatibility import
  docs/development/                   # task notes as needed
project-fe/
  AGENTS.md                           # FE standing rules and path to home
  .agents/rules/architecture.md        # FE conventions, not BE conventions
  .agents/skills/ui-run-tests/SKILL.md  # local reusable procedure, if needed
  CLAUDE.md                            # only if needed
```

SQL and Terraform follow the same local guidance pattern. All roles and daily workflow skills have one canonical home; technical rules and technical skills belong to their owning root. Native entry locations may change with host capabilities. `.agents/roles`, `.agents/rules` and `.agents/workflow` are **our conventions, not automatic discovery standards**. Only generate selected hosts and areas. Do not duplicate workflow skills across repositories.

## Standing rules and detailed rules

Keep universal working constraints and important local rules directly in `AGENTS.md`. Use detailed `.agents/rules/*.md` only for substantial area-specific content; explicitly tell the worker to read the applicable files before work. Native scoped rule files are optional thin pointers, not copies of the rules. Resolve paths relative to the named target root. If multiple roots' instructions are loaded together, apply only the rules whose scope matches the current root/path. Global host/organization safety policy remains binding; conflicting project instructions require clarification, not silent precedence tricks.

### AGENTS.md template (adapt, do not replace existing guidance)

```markdown
# Project guidance

## Project setup
- Setup guide version: 1.2
- Repository/root alias: <alias>
- Technical areas and paths: <area -> path>
- Workflow home: <root alias and path>
- Included/excluded roots: <list>
- Stack and package manager: <confirmed>
- Enabled agents and models: <confirmed roster>
- Test policy: <enabled/disabled, permitted test changes>
- Required local checks: <exact commands or confirmed unavailable>
- Safe test environment: <local/sandbox, prerequisites>
- Delivery: <provider, branch policy, MR target, naming>
- Integrations: <approved service names, or none>
- Task notes: <approved path and commit policy>
- Canonical roles: <workflow-home root>/.agents/roles/
- Existing and canonical rules/skills: <root-relative paths>
- Host discovery/invocation: <confirmed per host>
- Repository map (home only): <alias, relative path, area, access, write scope>

## Working rules
- Read relevant local instructions and existing code before editing.
- Limit changes to approved roots, paths and behavior. Preserve user changes.
- Use only approved dependencies, tools and services; never read or expose secrets.
- Confirm material decisions and the implementation plan before edits.
- Independently review changed code and report actual verification evidence.
- Re-check affected evidence if the code, relevant dependencies or environment changes.
- Do not commit, push, create MRs, modify issues, deploy or change infrastructure without explicit authority.
- Permanent AI instruction changes require explicit approval.

## Project map
<short factual map of entry points, important modules and local conventions>
```
For each root, add confirmed project conventions and require reading applicable detailed rules. Avoid repeating the home map in all roots; other roots link to the home and state their own access boundary. Do not modify reference-only roots just to add configuration. If local rule content cannot be found, ask or stop; never replace it with generic assumptions.

## Skills and runtime content

Copy the package's `templates/runtime/.agents/` tree into the approved workflow home, retaining its structure. The common implementation workflow reference is shared by the feature and bug skills only. Explain-code has its own strictly read-only procedure and does not load the implementation/delivery reference. Feature SKILL.md loads exactly one level reference; no duplicated level instructions. Daily skill names are `implement-feature`, `fix-bug` and `explain-code`; manual invocation only, with host-specific policy where supported. Use the `run-tests` example in [agents.md](agents.md) only when tests are configured. Technical skills should be short, area-specific and created only for actual repeatable work. Use unique names (e.g. `be-run-tests`, `ui-run-tests`). A technical skill need not be globally discoverable: a worker can explicitly read the canonical file under its assigned root. Never rely on automatic discovery across Git roots.

### Discovery strategy (per host, per skill)

1. Prefer native discovery of the canonical `.agents/skills/<name>/SKILL.md` when verified; no wrapper for that host. Codex uses this location natively. For other hosts, check the selected surface and version.
2. When a different native directory is required, create a thin entry there. Its name and short description are discovery metadata only; no full workflow logic. It explicitly reads the canonical skill from workflow home, forwards the user's original arguments, resolves references from the canonical directory and stops if inaccessible. Example (native metadata varies):

```markdown
---
name: implement-feature
description: Implement an approved feature with quick, standard or extended depth.
---
Read the workflow home's `.agents/skills/implement-feature/SKILL.md` now.
Use its instructions with the original user request and selected level.
Resolve references relative to that canonical skill, not this wrapper.
Do not proceed if the file cannot be read. Require explicit invocation and the gates applicable to that skill. For explain-code, preserve read-only scope and do not enter implementation gates.
```

3. Validate exactly one effective discovery route per host; some hosts scan other hosts' directories. If duplicate names are found, use verified native filtering/discovery controls or remove redundant entries only with developer approval. Do not assume precedence. If duplicates cannot be eliminated safely, use explicit file-based invocation from the main session and disclose limitation. Never invoke a wrapper recursively or rely on a Markdown link alone to load content.
4. If the host cannot read canonical references, stop or offer an explicit fallback. If developer requires native discovery and approves generated copies, generate them from canonical files using one reviewed deterministic regeneration operation, mark them generated/read-only by convention and verify equality (excluding metadata). Never ask developers to edit copies manually. No automatic global changes, symlinks or hooks by default. If copies are used, the approved regeneration procedure must also be documented and run after canonical edits; report drift instead of silently continuing. This is fallback only, not the default design.

## Agent role entry pattern

Store full role bodies once in home `.agents/roles/<name>.md`. Each host's native agent file contains its native name, short description, supported model/tool policy and an explicit instruction to read the canonical role, target root AGENTS.md and relevant rules/skills. Resolve the workflow home using the confirmed repository map, not guessed current directory. If the subagent cannot read them, return BLOCKED. Host metadata is allowed to differ; role behavior is not. Do not substitute a main agent role-play for independent review.

## Maintenance

Modify canonical rules, skills, common workflow guidance or roles once. Re-run discovery and reference checks for selected hosts after changes, and validate discovery metadata if names/descriptions changed. Native entries own only discovery and permissions/model metadata. Do not change shared behavioral instructions as part of normal feature or bug work. Propose policy changes for developer approval. No external framework or synchronization service.
