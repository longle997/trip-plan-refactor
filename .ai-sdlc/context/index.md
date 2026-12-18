# TripPlan context

- **OBSERVED** — TripPlan is a single Git repository. Start with the [approved UI mockup](../../.superpowers/brainstorm/1569-1796313814/content/trip-planner-mock-ui.html), the [requirements index](../../docs/superpowers/requirements/README.md), and the [release ticket](../../docs/superpowers/requirements/phase-06-deployment/P6-02-release.md).
- **OBSERVED** — The workspace includes a [TripPlan marketplace](../../.agents/plugins/marketplace.json) and [Codex plugin setting](../../.codex/config.toml) for AI SDLC.
- **OBSERVED** — The [original design spec](../../docs/superpowers/specs/2026-12-03-trip-planner-design.md) and some later tickets describe different hosting and access models. See [architecture](architecture.md) and [contracts](contracts.md) before relying on either description.
- **OBSERVED** — The [manifest](manifest.json) identifies the source snapshot, including locally modified files. Recheck the live files before using the map to make implementation decisions. See [testing](testing.md) for existing acceptance criteria and coverage gaps.
