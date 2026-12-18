# Proposal: project-local Codex-native SDLC harness

**Status:** analysis and proposed mapping for review. No project configuration, skills, agents, rules, task records, or application code have been modified by this analysis.

**Upstream:** [khanhtoanng/pirates-sdlc-plugins](https://github.com/khanhtoanng/pirates-sdlc-plugins), shallow clone at `/tmp/pirates-sdlc-migration-upstream`, commit `c97c41be088502b7b5d9741fcf691c8fd21666e5` (2026-12-04, plugin version 0.10.1). The temporary clone is not a durable source of truth. Preserve this URL and commit in the eventual harness README and update from a fresh clone.

## Executive decision

Build a **project-local Codex harness**, not an installed plugin. Keep the main Codex agent as coordinator and the existing SDLC workflow's important contracts. Use six native custom-agent profiles, on-demand skills and references, and native Codex configuration. Delegate selectively, with a genuinely fresh independent reviewer for Feature/Bug code changes when the host can provide and verify one.

The requested architecture deliberately differs from upstream: upstream says to run the installed plugin and route Intent, Spec and Architect through its configured stage runner; this proposal adapts the procedures into project-owned files and allows safe inline stages. That change is explicitly requested for this migration. Feature/Bug/Spike, Quick/Standard/Extended, approval revisions, snapshot-bound independent review, test evidence and resume boundaries remain.

## Evidence from upstream and this workspace

### Upstream

- `plugins/ai-sdlc/plugin.json` and its Claude/Cursor manifests describe version 0.10.1 and skill/agent packaging; root `.agents/plugins/marketplace.json` and `.claude-plugin/marketplace.json` are marketplace descriptors, not needed to discover native project skills.
- Four upstream skill entrypoints: `sdlc-work`, `sdlc-setup`, `sdlc-doctor`, `sdlc-reflect`. The coordinator loads `routing`, `modes`, `runtime`, `model-routing`, then the relevant workflow and role/practice references.
- Three workflows: Feature → applicable Intent/Spec/Architect/Developer/Reviewer; Bug → applicable diagnosis/Developer/Reviewer; Spike → bounded Researcher scope/research/optional experiment/decision. Extended artifacts and revision-specific approvals are defined by `core/modes.md`.
- Six canonical role procedures: Intent, Spec, Architect, Developer, Reviewer and Researcher. Shared practices cover AC classification, discovery, TDD, smallest change, delegation, human decisions, context, workspace, learning and optional integrations.
- The upstream `config/model-routing.json` targets cross-host Claude Opus/Sonnet policies; its Codex adapter explicitly uses a parent-model fallback. The current task instead requests model and reasoning preferences in native agent TOMLs. Actual selected model/effort must still be host-evidenced.
- The plugin's `scripts/build_context.py` builds a bounded explicit-path context packet. It is optional; inspect its dependencies and behavior before adapting it.
- Upstream CI runs static manifest/workflow validation, model-routing and context tests, scorer self-test, and evaluation unit tests. The evaluation runner can start real host sessions and explicitly says they may cost money; those live evaluations were not run.
- No `LICENSE`, `COPYING`, `NOTICE`, SPDX or copyright notice was found in the cloned tracked source. Do not invent a license; preserve any notices found on deeper per-file inspection and record provenance. Copying/adapting upstream text or tests remains subject to whatever rights actually apply; the repository's licensing intent is not stated in the inspected clone.

### Existing application and config

- One observed Git root: `/home/long/trip_plan/trip-plan`, HEAD `bb72c8fa5865a42754cfde99dadbdff36a95c5d4`, branch `main`; the worktree is dirty and `frontend/`, `.agents/`, `.codex/`, `.sdlc/`, and analysis documents are untracked. Preserve all existing work. There is no project `AGENTS.md` found outside dependencies.
- `frontend/` is an existing React 19 + Vite 7 JavaScript application. `npm test` uses Node's test runner and `npm run build` uses Vite. The service adapter uses browser IndexedDB in demo mode and a proposed HTTP/Supabase integration for integrated mode; the backend is planned, not established as implemented.
- `.codex/config.toml` currently disables `ai-sdlc@tripplan-local` and `ai-sdlc@ai-sdlc-local`. Preserve these existing values when merging; do not silently enable either plugin. There are currently no project `.codex/agents/` or `.codex/rules/` directories.
- Existing `.agents/skills/{sdlc-work,sdlc-setup,sdlc-doctor,sdlc-reflect}` are local, user-owned snapshots. Comparing to upstream's corresponding skills found four entrypoints with local progress additions, a local-only progress reference, and local-only `sdlc-work/config/model-routing.json`. Preserve and merge these customizations rather than overwriting. The upstream model policy lives at the plugin root, while the local snapshot has its own copy.
- `.ai-sdlc/context/` describes an older project snapshot and says the frontend does not exist; its manifest does not cover the currently untracked frontend. Treat it as **stale**. Refreshing it is a separate, approval-aware setup operation, not a prerequisite for migration; never rely on the old map as current.
- `.sdlc/changes/remove-trip/` is existing work. Its `state.json` reports `needs_decision` at review, with a historical review finding. It also has incomplete/inconsistent-looking metadata (for example, stage revision/approval fields and material decisions do not fully align). Do not rewrite or silently migrate it; validate identity, approvals, status and snapshot before any resume. Creating the new harness does not approve or complete that task.
- Current environment reports `codex-cli 0.174.0-alpha.17`; this session can create distinct subagent sessions, but native project role discovery, configured model selection, and dispatch of the six proposed agent definitions are **not yet verified**. Local feature flags and permissions vary by surface/version.
- The current sandbox exposes the repository root for writes but lists `.agents` and `.codex` as read-only protected paths. Actual Phase 2 writes to those paths require the host's permission/approval mechanism even after architecture approval; do not treat architecture approval as a sandbox override. `/tmp` and workspace documentation are writable.

## Proposed project-local architecture

```text
AGENTS.md                                      # project constraints, commands, pointers
.codex/
  config.toml                                  # merge native settings; preserve disabled plugins
  agents/
    intent.toml  spec.toml  architect.toml
    developer.toml  reviewer.toml  researcher.toml
  rules/
    sdlc.rules                                 # narrowly scoped command policy, if approved
.agents/skills/
  sdlc-work/SKILL.md                           # explicit-only main-agent coordinator
  sdlc-work/agents/openai.yaml                 # allow_implicit_invocation: false
  sdlc-work/references/core/                   # routing, modes, runtime, Codex routing evidence
  sdlc-work/references/workflows/              # feature, bug, spike
  sdlc-work/references/roles/                  # six canonical procedures
  sdlc-work/references/practices/              # canonical shared procedures
  sdlc-setup/SKILL.md                          # Codex/project setup and context
  sdlc-doctor/SKILL.md                         # Codex-native diagnostics
  sdlc-reflect/SKILL.md                        # opt-in evidence-based reflection
  sdlc-tdd/SKILL.md                            # thin standalone entry, canonical reference
  sdlc-code-review/SKILL.md                    # thin standalone entry, canonical reference
  sdlc-bug-diagnosis/SKILL.md                  # thin standalone entry, canonical reference
  sdlc-smallest-change/SKILL.md                # thin standalone entry, canonical reference
.sdlc/changes/                                 # existing + future task records; no bulk migration
tests/sdlc/                                    # adapted offline contracts and eval fixtures
scripts/sdlc/                                  # bounded context/snapshot tools if justified
docs/codex-sdlc/README.md                      # usage, config, provenance and update procedure
```

The `sdlc-` prefix on the four standalone skills is proposed to avoid collisions with similarly named installed skills. Each entrypoint should remain short and reference the single canonical procedure rather than duplicate it. `sdlc-reflect` retains explicit opt-in. `sdlc-work/agents/openai.yaml` is the Codex-native explicit-only mechanism, not merely the upstream `disable-model-invocation` frontmatter. [Codex skill invocation policy](https://learn.chatgpt.com/docs/build-skills).

### Native agent profiles

Each `.codex/agents/<role>.toml` will have a matching `name`, concise `description`, and `developer_instructions` that direct the agent to the canonical `.agents/skills/sdlc-work/references/roles/<role>.md`, task-specific input and required return format. The coordinator supplies paths, scope, snapshot/evidence and relevant accepted decisions. Role names and filenames match exactly. The reviewer must be a fresh session and cannot delegate its verdict.

Codex documents project-local standalone agent TOMLs with `name`, `description`, `developer_instructions`, and optional `model`/`model_reasoning_effort`. [Codex custom subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents). Proposed defaults: **omit model and effort** until this installation's model catalog, entitlement and host behavior are actually verified; this inherits host/session defaults rather than hardcoding an unsupported model. Place explicit settings in the six native TOMLs only after a supported value is confirmed or supplied by the owner. Document commented examples as examples, not promises. If host evidence does not expose selected model/effort, report `unknown`/`NOT VERIFIED`.

A native agent profile is not a security sandbox. Current Codex docs say custom agents inherit parent permissions and cannot override the parent sandbox/approval configuration. Do not claim `sandbox_mode = "read-only"` inside reviewer TOML enforces read-only access. Request read-only behavior, use parent-enforced sandbox/isolation when available, and test actual capability before claiming enforcement. Independence means a distinct reviewer execution, not exclusive filesystem isolation.

### Codex config and rules

- Merge `.codex/config.toml`; retain the two disabled plugin entries. Native standalone role discovery and any necessary `[agents]` settings must be tested against the installed CLI and trusted project layer; avoid redundant registrations or unsupported keys. Do not enable plugins or loosen sandbox, network or approval defaults.
- Proposed `.codex/rules/sdlc.rules`: only narrowly targeted `prompt` rules for clearly specified external mutations, such as literal `git push`, `gh pr merge`, and `gh release create`; avoid `allow` rules or broad shell prefixes. Validate both matching and non-matching examples with the installed `codex execpolicy check` **if available**. These are command prefix rules, not a complete authorization or security boundary; wrappers, shell forms and project trust influence coverage. If unsupported by the installed host, report the check and enforcement as unavailable, not passed. [Codex rules](https://learn.chatgpt.com/docs/agent-configuration/rules).
- `AGENTS.md` will contain concise, observed application constraints: frontend location and commands, preserve existing dirty work, no assumed backend, and relevant data/security conventions. It will point to the explicit SDLC skill rather than force the full workflow on every request. Existing instructions found during implementation must be merged, not replaced.

## Detailed upstream-to-local migration mapping

Paths below are relative to the upstream clone (`plugins/ai-sdlc/` unless stated) and the target repository. `Adapt` means merge with the existing local file, not overwrite it.

| Upstream source | Proposed target / treatment | Migration details |
| --- | --- | --- |
| `plugin.json`, `.claude-plugin/plugin.json`, `.cursor-plugin/plugin.json`, root marketplace manifests | No plugin install or new marketplace; provenance in `docs/codex-sdlc/README.md` | Packaging/discovery manifests are not used by the native harness. Preserve existing disabled project config; don't delete user-owned artifacts automatically. |
| `skills/sdlc-work/SKILL.md` | Adapt `.agents/skills/sdlc-work/SKILL.md` + add `agents/openai.yaml` | Main-agent coordinator, progressive disclosure, exact route and completion reporting; replace mandatory upstream stage-runner routing with selective Codex-native dispatch. Merge local progress changes. |
| `skills/sdlc-{setup,doctor,reflect}/SKILL.md` | Adapt the four existing `.agents/skills/` trees | Setup inspects/mapping for this project rather than telling users to install a plugin; doctor tests native discovery/dispatch; reflect remains explicit and proposal-only. Preserve local progress instructions. |
| `skills/sdlc-work/references/core/routing.md` | Same relative local path | Preserve exactly three task types and their exit meaning; update plugin-specific terminology only where needed. |
| `.../core/modes.md` | Same relative local path | Preserve mode selection, canonical task-home, schemas, stage order, approvals, resume, stale evidence and failures. Existing legacy task records stay in place. |
| `.../core/runtime.md` | Same relative local path | Preserve scope, authority, snapshot, repair cap, status and completion invariants; replace cross-host router reference only after all consumers migrate. |
| `.../core/model-routing.md` + `config/model-routing.json` | Replace with concise Codex-native dispatch/evidence reference; native model settings in `.codex/agents/*.toml` | Inventory and update every reference, host adapter, test, receipt and doc first. Remove the old local JSON only after zero live references and parity tests pass; preserve its history/provenance and avoid modifying existing task records. |
| `.../workflows/{feature,bug,spike}.md` | Same relative local paths | Preserve workflow stage ordering, conditional applicability, outputs and Extended artifact names; revise invocation language for native roles and selective stages. |
| `.../roles/{intent,spec,architect,developer,reviewer,researcher}.md` | Same relative local paths + six `.codex/agents/<role>.toml` adapters | Keep each procedure canonical; TOML supplies identity and short instructions, not a second full copy. Reviewer receives exact snapshot, evidence and independence status. |
| `.../practices/{coverage,discovery-interview,review,tdd,smallest-change,delegation,workspace,project-context,learning,integrations}.md` | Same relative local paths | Preserve safety and evidence contracts; replace cross-platform routing where necessary. Standalone skill wrappers link to canonical `tdd`, `reviewer`, bug workflow/diagnosis, and `smallest-change` references. Optional integrations stay opt-in and never auto-install. |
| Local-only `.../practices/progress.md` | Preserve and adapt in place | Retain user-visible progress, adjust verbosity to compact output and actual Codex evidence; do not silently discard local modifications. |
| `.../hosts/codex.md` | Adapt as native project host reference or fold narrowly into native dispatch reference | Replace plugin installation claims; preserve host capability, inheritance, sandbox and reviewer evidence caveats. |
| `.../hosts/{claude,cursor,copilot}.md`, `agents/*.md`, `com.github.copilot/agents/*.agent.md` | No native runtime dependency; document provenance | Codex-only project harness no longer loads cross-host wrappers. Do not delete local host docs until consumer/path checks and approved migration plan are complete. |
| `scripts/build_context.py` | Candidate `scripts/sdlc/build_context.py` | Port only if useful after inspection; retain bounded explicit paths, secret exclusions and source identity behavior, with adapted tests. |
| `tests/validate.py` | `tests/sdlc/test_contracts.py` + small path/frontmatter/TOML checks | Replace plugin layout and Claude model string assertions with native roles, reference resolution, explicit invocation, task/mode and stage invariants. Avoid tests that merely assert prose. |
| `tests/test_model_routing.py` | `tests/sdlc/test_agents.py` | Validate agent names/schema, relative refs, allowed optional model/effort fields and evidence reporting; never assert unsupported hardcoded models. |
| `tests/test_context_bundle.py` | `tests/sdlc/test_context.py` if helper retained | Keep behavioral checks for path bounds, secret exclusions and snapshot metadata. |
| `tests/evals/{scenarios.json,host_cases.json,grade.py,score.py,validate_contracts.py,test_*.py,compare.py,usage.py}` | `tests/sdlc/` fixtures and offline tests | Preserve applicable scenario contracts, snapshot/approval checks and synthetic scorer tests; remove cross-host-specific and plugin-path assumptions, record provenance, and distinguish offline evidence from host execution. |
| `tests/evals/run.py` | Optional `tests/sdlc/run_codex_smoke.py` | A separate opt-in live, isolated fixture runner only if useful; no automatic spending, unsafe sandbox flags, or write access to the real workspace. Actual dispatch and model evidence must come from structured host traces. |
| `docs/{TASK_RECORDS,TASK_ROUTES,EXTENDED,MODEL_ROUTING,EVALUATION,...}` | `docs/codex-sdlc/README.md` and links to canonical refs | Explain configuration, invocation examples, provenance, update procedure and known deviations without duplicating the runtime contracts. |
| Existing `.sdlc/changes/remove-trip/*` | Leave unchanged | No rewriting, migration, inferred approval or resumption without separate identity/freshness checks. |

## Proposed workflow behavior and deviations

1. **Feature / Bug / Spike preserved.** Spike remains read-only research unless a separate scratch grant authorizes an experiment; never silently become delivery.
2. **Quick / Standard / Extended preserved.** Quick uses inline implementation and a fresh independent reviewer; Standard runs applicable responsibilities and delegates only when useful; Extended retains revision-specific artifacts, checkpoint approvals, task state and resume verification.
3. **Stage dispatch differs from upstream.** Upstream requires its configured native stage runner for Intent/Spec/Architect whenever those stages run; the project-native coordinator can perform them inline when specialization or independence is not needed, or select the appropriate native agent where justified. The reviewer remains separate and fresh.
4. **Model policy differs.** Cross-platform Opus/Sonnet policy and its JSON router are replaced by optional native agent TOML model/effort settings. Defaults are inherited/unspecified until supported choices are verified. No actual model identity is inferred from configuration alone.
5. **Setup/doctor scope differs.** They will inspect the project-local Codex harness, not install or manage the upstream plugin across hosts. Context-map writes still require the user/host authority applicable to that operation.
6. **Namespaced standalone practices.** Proposed `sdlc-*` wrappers minimize accidental collision with globally installed TDD/review skills. The canonical procedure remains in a single referenced file. This adds discoverable entrypoints but no automatic execution during unrelated tasks.
7. **Rules add narrow runtime checks.** These are an optional local policy layer, not a replacement for sandbox, managed policy, or authorization. Prefixes are deliberately limited and must be tested in this Codex version.
8. **No claim of visual or integration verification.** This repository previously could not bind a browser-preview port in the active sandbox. Browser tests, live backend integration, production operations and actual native agent discovery/dispatch must be reported according to real evidence.

## Verification plan after architecture approval

1. **Safe preflight:** recheck protected paths, exact existing contents, user-owned changes, clone revision, applicable notices and task record status. Stage edits in `/tmp` or an isolated workspace before applying the approved mapping; never modify application code.
2. **Offline syntax and path tests:** Python `tomllib` for TOML; skill metadata and `openai.yaml` validation; resolve all relative paths and role names; test rules with the installed native checker where supported; reject broken links and duplicate discovery names.
3. **Workflow tests:** adapt upstream contracts to prove route/mode matrices, exact stage ordering, revision-specific approvals, resume/freshness and invalidation, AC coverage, snapshot digest change detection, pending-review behavior and no accidental source changes. Test state migration using temporary copies, never the live `remove-trip` record.
4. **Evidence-aware tests:** verify reviewer handoff includes changes including relevant untracked files, hash before/after, command/test output, scoped roots and actual distinct-session evidence. Assert `NOT VERIFIED`/pending on missing evidence, never infer model selection from requested TOML.
5. **Host discovery and dispatch:** in an isolated trusted test workspace and a fresh Codex session, inspect the actual skill catalog and six native roles; perform a bounded no-write reviewer dispatch and capture host-generated start/return metadata. Test explicit-only coordinator invocation and supported role settings. If the host/version, permissions, authentication, network or available tools prevent any part, record **NOT VERIFIED**, not a synthetic success. Real model calls can use time/tokens; use small fixtures.
6. **Review and handoff:** inspect exact diff and user-owned files, independently review harness changes where host dispatch is available, report all passing/failing/not-run checks and remaining risks, and deliver `docs/codex-sdlc/README.md` with the tested commands and update/rollback procedure.

### Baseline checks already executed on the upstream clone

All of the following completed successfully in `/tmp/pirates-sdlc-migration-upstream`: `python3 tests/validate.py`, `python3 tests/test_model_routing.py` (9 tests), `python3 tests/test_context_bundle.py` (4), `python3 tests/evals/score.py --self-test`, and `test_grade.py` (18), `test_contracts.py` (8), `test_compare.py` (6), `test_usage.py` (8). These checks validate the upstream plugin's static/synthetic contracts only. They do **not** validate the proposed native harness, actual Codex discovery, dispatch, review independence, approvals or resume.

## Approval requested

Approve this architecture and mapping to begin the project-local implementation. Approval covers the described harness changes within this repository; it does not authorize application code changes, package installation, deployment, task-record edits, privilege escalation outside the host's approval mechanism, or automatic external integration setup. Model and reasoning defaults will initially inherit the host until verified. If you prefer different names or command-rule prefixes, specify them with your approval.
