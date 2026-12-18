---
name: sdlc-setup
description: Inspect, map, or propose configuration for this project-local Codex SDLC harness and its workspace; not product implementation.
---

# SDLC setup — inspect first

Follow `../sdlc-work/references/practices/progress.md` for concise updates. Start read-only: discover actual Git roots, project instructions, effective access, source/build/tests/CI, current Git state, existing task records and the project-local `.agents/skills/` and `.codex/` configuration. Classify roots as available/readable, relevant, authorized writable, or excluded; workspace visibility is not write authority.

- **inspect:** report roots, instructions, conflicts and Codex readiness. Do not write files.
- **map:** inspect relevant source, docs, tests, build/CI and contracts; propose a concise evidence-backed context bundle in one authorized `.ai-sdlc/context/` root. Show exact paths and summaries and wait for explicit approval before creating or updating files. Bundle only `index.md`, `architecture.md`, `testing.md`, optional `contracts.md`, and `manifest.json`. Link sources; distinguish OBSERVED, INFERRED and UNKNOWN. Record source revision, paths, dirty files and Git blob IDs where available; otherwise report freshness NOT VERIFIED. Never overwrite manually maintained files: create only missing paths and update only files clearly identified by the manifest as generated; report conflicts. For multi-root use, choose one workspace root and record aliases and relative roots, without duplicate bundles.
- **configure:** inspect and propose exact changes to project-local harness configuration and/or optional workspace profiles. Preserve owner/project rules, existing changes and host restrictions. Make changes only with explicit authorization and the host's actual permission. Do not install dependencies, plugins, hooks, MCP servers or external skills without explicit approval. Verify using `$sdlc-doctor` or report unavailable checks.

Context mapping does not generate AGENTS.md, code, tests, hooks or host configs. Configuration changes require their own scope and approval; no source-edit or deployment authority follows automatically. For repeated multi-repository use, optionally propose one owner-chosen `.ai-sdlc/workspace.yaml`; verify declared relationships against evidence.

Report discovered roots, instruction conflicts, proposed/approved edits, Codex discovery and Reviewer status, context path/freshness when mapped, unavailable checks and the next action. See `../sdlc-work/references/practices/workspace.md` and `../sdlc-work/references/practices/project-context.md`.
