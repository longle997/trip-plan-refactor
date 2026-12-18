# TripPlan Refactor

This checkout keeps TripPlan's React/Vite application, FastAPI API, and
Supabase database design. The UI pilot shares actions and form controls across
Expenses, Settlement and Itinerary without applying a new global CSS reset.

- [Frontend setup and shared UI](frontend/README.md)
- [Backend setup and module boundaries](backend/README.md)
- [Desktop and mobile integration checks](scripts/verification/README.md)
- [Refactor checkpoint](docs/development-checkpoints/2026-12-18-tripplan-refactor.md)

## Local AI SDLC skills

This project has editable AI SDLC skills under `.agents/skills/`. Open the project in Codex and start a new session to discover them. Invoke the main workflow explicitly with a task type, mode, and request:

```text
$sdlc-work feature standard Add trip sharing by link
$sdlc-work bug quick Fix the itinerary date picker
$sdlc-work spike standard Compare offline storage approaches
```

Choose `quick` for a small, clear task, `standard` for normal engineering work, `extended` for approval at each applicable stage, or `auto` to let the workflow select a mode. Task types are `feature`, `bug`, and `spike`.

Check the setup with:

```text
$sdlc-doctor codex /home/long/trip_plan/trip-plan
```

The workflow is a skill, not a separately selectable agent. Customize its instructions and role references in `.agents/skills/sdlc-work/`; its model-routing policy is in `.agents/skills/sdlc-work/config/model-routing.json`. The local files are a snapshot and do not automatically update when the source checkout changes.

For live SDLC progress and optional diagnostic tracing, see [observability](.agents/skills/sdlc-work/references/practices/observability.md). Request `debug` to include detailed observed events; request a `trace.jsonl` to persist them in an existing authorized task directory. Traces do not replace task state or runtime evidence.

Older AI SDLC plugins may still be installed globally. The project configuration disables them, but their effective status has not been verified in a fresh session. If there is ambiguity, explicitly ask Codex to use `.agents/skills/sdlc-work/SKILL.md` from this project.
