# Cursor host notes

- Local development: copy the plugin folder (including `.cursor-plugin/plugin.json`, `skills/`, `agents/`) into `~/.cursor/plugins/local/ai-sdlc/`; then restart/reload Cursor and inspect Customize → Plugins. A symlink pointing outside the local plugin folder can be skipped by Cursor.
- Cursor-native manifest enables skills plus `agents/sdlc-reviewer.md`. Verify that it is discovered, and that native delegated review actually ran; don't infer it from a YAML file alone.
- Multi-root Cursor workspace can contain independent repositories. The runtime must inspect instructions in every relevant root and verify access; a local IDE session is different from restricted cloud/worktree execution.
- Project rules and `AGENTS.md` / `CLAUDE.md` remain project-owned. Do not auto-add an always-on rule for all projects; invoking `sdlc-work` is explicit.
- Cursor plugin format is host-native; portable `plugin.json` is kept for Claude/Codex interoperability. Test both current host interpretation and plugin discovery before using native-specific claims.

## Model routing

- Intent, Spec and Architect request the configured `sdlc-opus-stage` agent. Do not assume Cursor honors a model request merely because the agent is discovered.
- Resolve the canonical request against the exact model identifiers exposed by the active Task/subagent tool. Do not invent a Cursor model slug or append a reasoning suffix when the policy uses `host_default`.
- Treat Opus routing as **not verified until a live dispatch smoke test** records the actual subagent model from host-generated evidence. A discovered agent or a `model` frontmatter value alone is not proof that the requested model ran.
- If the host cannot honor the requested model, use the configured parent-model fallback only when that fallback can actually be executed and verified; otherwise report `not_verified` or BLOCKED. Do not claim Opus ran.
- The Coordinator, not the stage agent, creates the `MODEL_ROUTE` receipt from host-generated evidence. When a model identifier itself fixes a reasoning level, record that actual effort; otherwise use `unknown` when the host does not expose it.
- References: [Cursor subagents](https://cursor.com/docs/agent/subagents) and [Agent configuration](https://cursor.com/docs/agent-sdk/reference/agent-config).
