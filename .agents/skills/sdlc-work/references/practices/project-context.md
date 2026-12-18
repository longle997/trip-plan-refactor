# Project context map and progressive loading

Use this practice when a repository contains `.ai-sdlc/context/manifest.json`. The map is an optional navigation aid, not a prerequisite or source of authority.

## Progressive loading

Load context in three levels. Stop when the task has enough verified evidence; do not load every reference or copy the full map into each prompt.

1. **Coordinator baseline:** request, project instructions, task/mode rules, Git snapshot and central routing policy.
2. **Stage context:** only the selected workflow, active role instructions and practices required by that role. Use the map index to identify candidate source paths.
3. **Source context:** open only relevant contracts, symbols, callers, tests and implementation files. Expand to adjacent files only when live evidence reveals a dependency or unresolved risk.

For worker handoffs, pass the compact context packet produced by `scripts/sdlc/build_context.py` when the script is available. Supply explicit repository-relative paths; the script does not crawl the repository or choose files. If it is unavailable, use the same bounded contract manually and record the root revision and selected paths.

## Trust and freshness

1. Read `index.md` and `manifest.json` before opening other generated context files.
2. Confirm the manifest belongs to the current repository/workspace root and inspect its source revision and source-file list.
3. Recheck relevant source paths and recorded Git blob IDs when available. If the source revision changed, a referenced file is dirty/missing, or freshness cannot be verified, label the affected context STALE or NOT VERIFIED and inspect live sources.
4. Source code, current project instructions, accepted requirements, approved plans and current Git snapshots remain authoritative. Generated context never grants access or edit permission.
5. If the map is absent or incomplete, continue task-specific discovery. Do not generate/update it during sdlc-work; sdlc-setup map owns generation.

## Select context by role

- **Intent / Spec:** locate only the product, domain and contract documents needed for unresolved decisions.
- **Architect:** identify candidate entry points, modules, contracts and tests; trace live callers/consumers and test seams before planning.
- **Developer:** consume the Architect's compact handoff; reopen implementation-critical paths on the current worktree before editing.
- **Reviewer:** use the map only to navigate. Independently inspect the current diff, callers, contracts and tests. A generated summary is not review evidence.

## Task context handoff

Pass a compact packet through the existing plan or task record; do not create another state store. Include only:

- Relevant repository-relative paths and symbols.
- Verified execution/data flow and affected contracts.
- Relevant tests and exact commands, when known.
- Material dependencies, assumptions and UNKNOWN items.
- Source revision/snapshot and freshness limitations.

Mark claims OBSERVED, INFERRED or UNKNOWN and cite source paths. Recheck implementation-critical claims against the live repository.

## Deterministic context collector

Run from the repository root, with explicit paths selected during discovery:

```bash
python3 scripts/sdlc/build_context.py \
  --root . \
  --path src/api.py --path src/services/customer.py --path tests/test_customer.py \
  --output /tmp/sdlc-context.json
```

The script records Git revision/status, hashes and bounded UTF-8 contents for those files only. It rejects paths outside the root, skips likely secret files and enforces a total content-byte limit. Review the generated packet before sharing it with another agent; it is evidence input, not approval or authority.

## Generated map contract

The setup skill may propose this compact bundle in one selected workspace root:

    .ai-sdlc/context/
      index.md
      architecture.md
      testing.md
      contracts.md       # only when useful evidence exists
      manifest.json

Keep documents concise and link to source files instead of copying their contents. Describe observed technology, entry points, module responsibilities, important flows, contracts, tests and useful commands. Qualify inferences and list material unknowns; omit unsupported sections.

The manifest records schema version, generator version, generation time, freshness, repository roots, source revisions, source paths and Git blob IDs when available, dirty source paths, and generated files. Keep source-file lists scoped to evidence used, not every repository file. If reliable source identity cannot be captured, freshness is NOT VERIFIED.

Do not generate AGENTS.md, CLAUDE.md, host rules, hooks, MCP configuration, code, tests or dependencies as part of the map. Do not overwrite manually maintained files.
