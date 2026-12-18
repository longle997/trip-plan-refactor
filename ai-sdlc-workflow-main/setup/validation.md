# Setup validation, customization and maintenance

Run only after Stop 0 and approved generation. Do not change application code or perform delivery. Separate static validation, observed runtime checks and pending developer actions.

## Static validation

- Compare exact file list against approved scope. No files in excluded/reference-only roots without separate approval. Keep existing customizations and unrelated dirty work intact. Validate root-relative paths including Windows/Linux path differences, Git roots and workflow-home references.
- Validate YAML/TOML/JSON syntax and supported host fields, skill folder names, role names and canonical path resolution. No placeholders, fake tool names, secret values, unexpected global changes or unsupported model identifiers. Check all runtime links and references resolve to installed files, not to the setup package.
- Confirm one authoritative behavior body per role, rule and skill; no unapproved duplicate native bodies. Check name collision and metadata consistency. Verify any approved generated-copy fallback against its source; report stale copies. Confirm root-local rules do not apply to other roots.
- Confirm a builder and independent review route for each writable area, configured safe checks (or recorded limitation), exact branch/delivery policy, and note path. No test-runner for unconfigured tests solely to satisfy a template.

## Per-host runtime acceptance (developer may need to perform)

Open a fresh session using the approved workflow home/workspace. Inspect host customization/skill/agent listings, not merely the model's claims. Confirm the three daily skills are discoverable once each or approved explicit-file fallback works. Verify manually invoked workflows do not initiate edits/delivery automatically. For a read-only dry run use `implement-feature quick Dry run: propose a plan only; do not edit` with host-native invocation. Verify correct level reference and common file read. Test `fix-bug` with a safe illustrative symptom; no patch before approval. Test `explain-code simple <known local symbol>` and `explain-code technical <known local flow>` with native invocation. Confirm actual source references, mode-appropriate detail and accurate diagrams (text fallback if rendering unavailable); observe that no files, tests, application commands, task notes or external services are changed or invoked by the skill. For multi-root explanations, verify the cited root aliases and scope. Compare pre/post Git status and relevant tool traces; Git status alone cannot prove absence of all side effects. Confirm a selected role can read canonical role and local rules, and a distinct reviewer is actually dispatched read-only. Verify access to intended roots and no unintended cross-root writes; do not test by attempting prohibited actions. Confirm requested model only if host evidence supports it. Record unavailable capabilities as UNVERIFIED or BLOCKED, not passed.

For cross-host validation, edit a harmless example in a temporary approved test fixture or inspect the actual read trace; confirm each selected host resolves the same canonical file. Do not modify actual project policy merely to test. If a host exposes duplicate registrations (including discovery of other host folders), reconcile before acceptance. Test relative references when launching from home and any approved alternative root. A CLI added directory is not proof of automatic instruction or skill discovery.

## Setup report

| Host | Native entry discovered | Canonical files accessible | Independent dispatch | Cross-root access | Status |
|---|---|---|---|---|---|
| selected host | observed / not tested | observed / not tested | observed / not tested | observed / not applicable / not tested | READY / PARTIAL / BLOCKED |

Report generated paths, retained files, commands/checks actually executed, host/version, model policy, known limitations, manual validation and startup commands. Do not commit or push. A static PASS cannot substitute for native runtime acceptance.

## Customize once

| Change | Canonical location |
|---|---|
| Project facts / exact checks | relevant root AGENTS.md |
| Coding standard | target root .agents/rules/ (or AGENTS.md for standing rules) |
| Agent behavior | home .agents/roles/<name>.md |
| Technical procedure | owning root .agents/skills/<name>/SKILL.md |
| Feature depth | home .agents/skills/implement-feature/references/<level>.md |
| Feature selection | home .agents/skills/implement-feature/SKILL.md |
| Bug workflow | home .agents/skills/fix-bug/SKILL.md |
| Code explanation | home .agents/skills/explain-code/SKILL.md |
| Shared gates, checks, note format | home .agents/workflow/shared.md |
| Model / tool access / native discovery | selected host's native entry and permissions |

Do not change native wrappers when editing behavioral content. Revalidate discovery after changes. To add a host or root or upgrade setup, return to the kit README.md (which invokes coordinator.md), reuse confirmed answers, inspect current state, propose only new/affected files and wait at Stop 0. Do not regenerate user customizations. The package has no automatic upgrade mechanism. Continue interrupted work using the saved Markdown note and the same daily workflow, not the setup coordinator.
