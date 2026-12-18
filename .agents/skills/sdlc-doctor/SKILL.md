---
name: sdlc-doctor
description: Diagnose this project-local Codex SDLC harness, skill and agent discovery, workspace scope, configuration and reviewer dispatch.
---

# SDLC doctor — inspect first

Follow `../sdlc-work/references/practices/progress.md` for concise updates. Work read-only unless a separate explicit repair grant is given.

1. Inspect the current Codex host/version and whether the project layer is trusted and loaded; inspect `.agents/skills/`, `.codex/config.toml`, `.codex/agents/`, and `.codex/rules/`. Report VERIFIED / NOT VERIFIED / UNAVAILABLE with evidence. File presence or valid TOML does not prove runtime discovery.
2. Check actual repository roots, permissions, instruction loading, worktrees, dirty/untracked work and cross-root scope. Check role names and reference paths; identify conflicts and legacy plugin copies without silently deleting them.
3. Check whether native roles can actually be discovered and whether a fresh Reviewer can be dispatched against an identified snapshot. A non-editing instruction or separate session does not enforce a read-only sandbox; agents inherit parent host permissions. Report host-generated start/return evidence and missing evidence honestly.
4. Verify routing exposes feature/bug/spike and modes define Quick/Standard/Extended, exact revision approval, persistence and resume. Check native per-agent model/effort only if configured; requested settings are not evidence that a model ran. Report unknown when no host evidence exists.
5. Check optional workspace profiles, model/effort values and rule syntax against the active host/version. Propose precise corrections; make no repair unless separately approved and permitted. A rule is not an independent sandbox.

If available, run local offline validators and label them static/synthetic, not proof of real host behavior. Return concise readiness findings: discovery, roots, reviewer, issues and next actions. Report unavailable checks and proposed scope. No plugin installation is required for this project-local harness.
