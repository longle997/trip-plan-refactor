# SDLC progress in chat

At the start of each meaningful step or role transition, post one short user-visible progress update: `SDLC | step=<step> | agent=<main|subagent:role> | model=<actual|unknown>`. For inline work use `main`; report a subagent only after the host starts it. Use the actual model only when host evidence identifies it; otherwise use `unknown`. Do not infer a model from a requested route or agent self-report.

Before dispatch, briefly identify the planned role, purpose and requested model or host default. Give the agent a concise scoped task and exclude hidden instructions, credentials and unrelated private data. Do not claim undisclosed context was included.

When dispatch returns host evidence of the actual model, include it in the next transition update; otherwise use `unknown`. Report a failed or unavailable dispatch and any inline fallback in one short update. Do not repeat status for every tool call. Preserve required route receipts and final-result formats.

In the final response, after any required SDLC_ROUTE line, include a compact `SDLC | step=<final step> | agent=<main|subagent:role> | model=<actual|unknown>` recap. When subagents ran, summarize their role and result; report requested/actual model only from evidence. Do not claim a subagent ran when dispatch was not confirmed.
