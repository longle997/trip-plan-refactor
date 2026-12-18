# SDLC execution observability

The coordinator reports actual execution; tracing is diagnostic, not a security control or proof of compliance. `task.md` and `state.json` remain authoritative. No instruction here changes workflow stages, approvals, delegation, review or permissions.

## Levels

Select `off`, `normal` (default), or `debug` through the user's task instruction, e.g. `$sdlc-work feature standard debug …`. `off` suppresses optional trace detail, not required progress or reporting. `normal` gives concise live transitions and outcomes. `debug` additionally reports actual reference reads, dispatch and model-route evidence, decisions, artifacts, verification and snapshot checks. Never infer a read, agent ID, model, fallback, test result, approval or independence: use `NOT_VERIFIED` when runtime evidence is missing. Distinguish agent reports from host evidence.

For each applicable stage, report at start and completion: stage, responsible role, inline or actual subagent strategy, relevant references actually read, expected result and actual outcome. State why a stage is skipped or blocked. Report routing/mode, dispatch/completion, inline execution, requested and host-reported model/effort and any evidenced fallback, decisions and approvals, artifact creation, test commands/results, and review/snapshot verification as they occur. Keep normal updates brief; group related events.

## Optional trace file

When explicitly requested or when an existing task record enables it, append JSON objects, one per line, to `.sdlc/changes/<task-id>/trace.jsonl` in the existing authorized canonical task directory. Do not create a task directory solely for logging. Open in append mode; never truncate or rewrite. Only one coordinator writes; if writing fails, report the gap and continue according to authoritative workflow persistence rules. Do not record secrets, raw tokens, source content or unnecessary personal data. Reference evidence by safe path, hash or host event ID, not raw payloads. File paths alone are agent-reported unless corroborated by tool results.

Required fields: `timestamp` (UTC ISO 8601), `task_id`, `stage`, `event_type`, `strategy` (`inline`, `subagent`, or `none`), and `evidence_ref` (or `NOT_VERIFIED`). Add `role`, `reason`, `outcome`, `source` (`host`, `tool`, `user`, or `agent`), and `agent_id` only when relevant and evidenced. Suggested event types: `route`, `stage_start`, `stage_complete`, `stage_skip`, `stage_failure`, `reference_loaded`, `dispatch`, `completion`, `inline`, `model_route`, `decision`, `approval`, `artifact`, `verification`, `independent_review`, `snapshot`. A failure closes the attempt; record a new start and successful completion for a retry. For a completed trace record every applicable stage and explicitly skip inapplicable stages with `reason`.

Example:

```jsonl
{"timestamp":"2026-01-01T00:00:00Z","task_id":"example","stage":"intent","event_type":"stage_skip","strategy":"none","evidence_ref":"NOT_VERIFIED","reason":"Existing requirements accepted"}
{"timestamp":"2026-01-01T00:00:01Z","task_id":"example","stage":"implementation","event_type":"stage_start","strategy":"inline","evidence_ref":"NOT_VERIFIED","role":"developer"}
{"timestamp":"2026-01-01T00:01:00Z","task_id":"example","stage":"implementation","event_type":"stage_complete","strategy":"inline","evidence_ref":"tool:example","outcome":"implemented"}
```

Monitor with `tail -f .sdlc/changes/<task-id>/trace.jsonl`. Validate with `python3 scripts/sdlc/validate_trace.py <path> --type feature` and add `--complete` for a completed task. The validator identifies structural omissions, not authenticity or compliance; check actual host events, test output, snapshot and task state independently. It accepts incomplete live traces without `--complete` but reports an open stage as missing completion. A trace must explicitly include skipped stages for completed validation. Debug tracing itself is not automatic runtime instrumentation: only observed events can be recorded.

For CLI sessions, when supported, run `codex exec --json ...` and inspect its JSONL output separately; check `codex exec --help` for the installed version and avoid saving raw output containing secrets. The desktop/API host may not expose equivalent runtime events; mark unavailable evidence `NOT_VERIFIED`. Investigate a skip or block by comparing its reason and evidence with the applicable workflow, role, `task.md` or `state.json`, and host output; do not infer approval from the log.
