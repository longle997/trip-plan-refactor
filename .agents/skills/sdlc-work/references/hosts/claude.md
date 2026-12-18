# Claude Code host notes

- Local development: start `claude --plugin-dir /absolute/path/to/plugins/ai-sdlc` from a project repository. Confirm namespaced skills (typically `/ai-sdlc:sdlc-work`, `/ai-sdlc:sdlc-setup`, `/ai-sdlc:sdlc-doctor`) in a real session.
- A persistent optional local marketplace is provided at repository root `.claude-plugin/marketplace.json` if needed; it is not required for `--plugin-dir`.
- For multiple independent repos launch from a chosen root and add other roots with `--add-dir`, or otherwise provide explicit allowed access. Added directories do not guarantee automatic loading of all root-level instructions, so read relevant `CLAUDE.md` / `AGENTS.md` and nested rules explicitly.
- Use genuine Agent delegation for independent review. Bundled native `agents/sdlc-reviewer.md` should be discovered; the Reviewer has no Git access, so the Coordinator supplies a hash-pinned diff and untracked content (see `roles/reviewer.md`). Verify actual review context and permissions.
- No auto hooks or third-party MCP servers are bundled. Never interpret `--add-dir` as authorization to edit every added repository.

## Model routing

- The central router assigns Intent, Spec and Architect to the `sdlc-opus-stage` agent, pinned to `claude-opus-5-5`. The agent profile intentionally omits an `effort` field.
- Treat `effort: inherit` as no per-agent effort override. Current Claude Code behavior does not apply the parent's selected effort to a subagent running a different model; absent a subagent-effort setting, Opus 5.5 uses its model default. Do not promise the same numeric effort as a Sonnet parent.
- Verify the dispatched agent's model from the active session/task trace (or `/tasks` where supported). If the requested model is unavailable or the profile did not take effect, use the configured parent-model fallback and report the actual model. The Coordinator creates the `MODEL_ROUTE` receipt from this host-generated evidence; the stage agent must not self-certify it.
- References: [Claude Code subagents](https://code.claude.com/docs/en/sub-agents) and [model configuration](https://code.claude.com/docs/en/model-config).
