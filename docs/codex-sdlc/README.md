# Project-local Codex SDLC harness

This repository owns its SDLC instructions under `.agents/skills/` and its Codex agents and rules under `.codex/`. It does not require installing the upstream repository as a plugin. The main Codex agent coordinates `$sdlc-work`; the six project-local agent profiles support bounded delegation and independent review. Actual capability depends on the running Codex version, project trust, managed policy and available tools.

## Start

- `$sdlc-work feature quick <request>`: bounded, low-risk change; implement inline when practical and obtain independent review.
- `$sdlc-work bug standard <symptom>`: investigate the expected contract and symptom, diagnose, repair and review.
- `$sdlc-work spike standard <question>`: research and decide; production changes require a separate request.
- `$sdlc-work feature extended <request>`: stage artifacts with explicit revision-specific approval.
- `$sdlc-work resume <task-id>`: recheck identity, approvals and source freshness before continuing a recorded task.
- `$sdlc-setup inspect`, `$sdlc-doctor`, and `$sdlc-reflect <completed-task>` provide setup inspection, diagnosis and opt-in learning respectively.
- `$sdlc-tdd`, `$sdlc-code-review`, `$sdlc-bug-diagnosis`, and `$sdlc-smallest-change` are narrower entrypoints; their canonical procedures live in the coordinator's references.

The full coordinator is explicitly invoked: `.agents/skills/sdlc-work/agents/openai.yaml` disables implicit invocation. Start a new session after modifying project skills, agents, rules or config and verify discovery in that session. The fact that files parse does not prove the active host loaded or used them.

## Agent configuration

`.codex/agents/{intent,spec,architect,developer,reviewer,researcher}.toml` are native role profiles. Their instructions refer to the corresponding canonical role files in `.agents/skills/sdlc-work/references/roles/`; they are not copies of the procedures. The coordinator runs stages inline when suitable and delegates when separation, a supported model choice or independent work is useful. Review is always a distinct fresh session for Feature/Bug code changes; if actual dispatch or independence cannot be verified, report REVIEW: PENDING and INDEPENDENCE: NOT VERIFIED.

The profiles intentionally omit `model` and `model_reasoning_effort`, so the host/session defaults apply. If desired, add supported `model = "<verified-model-id>"` and `model_reasoning_effort = "<supported-effort>"` to each relevant TOML only after verifying availability on the actual host/account. A configured or requested model is not proof of the model that ran; report actual host evidence or unknown. The project `.codex/config.toml` preserves its existing disabled plugin entries.

Agent instructions are not security controls. In particular, a reviewer instructed not to write inherits the parent session's effective permissions; a TOML role alone is not a read-only sandbox. Use real host-enforced isolation when needed and report what can actually be verified.

## Scope, state and safety

- Feature, Bug and Spike are task types; Quick, Standard and Extended are independent rigor modes. Auto selects a mode.
- Quick normally has no durable record; Standard uses a compact record when continuity is needed; Extended uses `.sdlc/changes/<task-id>/state.json` and stage artifacts, with explicit approval of each exact applicable revision. A plan or approval never grants unrelated edits, deployment or privileged operations.
- Before resuming, reload the exact record and approvals, check paths, authority, source/worktree snapshot and any changes that invalidate evidence. Do not silently relocate, rewrite, resume or approve legacy records. If identity or approvals cannot be established, ask before migrating them.
- Preserve staged, unstaged and untracked user work. Snapshot review inputs before dispatch and recalculate after return. A changed snapshot invalidates review. Never infer actual tests, subagent dispatch, reviewer independence or model selection.
- `.codex/rules/sdlc.rules` contains narrow prompt rules for literal `git push`, `gh pr merge` and `gh release create` prefixes. Rules require a trusted active project configuration and are not a complete authorization system; shell forms, wrappers, sandbox and managed requirements still matter. Do not add blanket allow rules.

### Snapshot and context helpers

```sh
python3 scripts/sdlc/snapshot.py --root . --path frontend/src --path frontend/package.json
python3 scripts/sdlc/build_context.py --root . --path frontend/src/model.js --output /tmp/tripplan-context.json
python3 scripts/sdlc/review_bundle.py --root . --path frontend/src --expectations /tmp/accepted.txt --evidence /tmp/verification.txt --output /tmp/review-bundle.json
python3 scripts/sdlc/review_bundle.py --root . --path frontend/src --expectations /tmp/accepted.txt --evidence /tmp/verification.txt --check /tmp/review-bundle.json
```

The snapshot helper produces a SHA-256 over a canonical JSON manifest of HEAD, explicit path scope, staged/unstaged binary-diff hashes, and relevant untracked paths and content hashes. It excludes `.sdlc/changes/` task records. For an exact review handoff, `review_bundle.py` assembles the staged and unstaged binary diffs, untracked content, accepted expectations and verification evidence into a private base64-encoded JSON file; it prints the SHA-256 of those exact bytes. Supply the file and digest to the Reviewer, who must decode and inspect the evidence. Inspect the bundle for sensitive content before sharing. The `--check` command recomputes the bundle and rejects any source, expectation, evidence or payload change. Capture again after review; missing or changed evidence is not a pass. Use explicit scopes that include all relevant paths, including both sides of renames.

The context helper requires explicit repository-relative paths, rejects escapes and skips configured sensitive path types; inspect its output before sharing. These helpers do not replace host permissions, required human approvals or judgment.

## Verify

```sh
python3 -m unittest discover -s tests/sdlc -v
codex execpolicy check --rules .codex/rules/sdlc.rules -- git push origin main
codex execpolicy check --rules .codex/rules/sdlc.rules -- git status
```

Tests may require Python 3.11+ (`tomllib`) or Python 3.10 with `tomli`; consult test output for actual environment support. Run native discovery, explicit invocation, fresh reviewer dispatch and approval/resume smoke tests only in a disposable trusted fixture and a fresh Codex session. Record real host event evidence; static checks and synthetic fixtures do not prove runtime discovery or isolation. Live agent calls consume resources and require working authentication/network. Do not run deployment, merge, publish or external writes as part of verification.

## Upstream provenance and updates

Adapted from [khanhtoanng/pirates-sdlc-plugins](https://github.com/khanhtoanng/pirates-sdlc-plugins), commit `c97c41be088502b7b5d9741fcf691c8fd21666e5`, plugin version 0.10.1. No license file or explicit license notice was found in the inspected upstream clone; no license is asserted here. Preserve any applicable per-file notices and verify reuse rights as appropriate.

For an update: clone upstream into temporary storage, record the new commit, compare with the pinned commit and this project's local changes, inspect upstream notices and tests, propose a scoped migration, obtain required authorization, adapt rather than blindly replace, and rerun offline and host-specific checks. Preserve project changes and task records. Keep upstream plugin installation disabled unless separately authorized.
