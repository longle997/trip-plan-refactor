# P6-03 — Monitor and recover the deployed service

**Phase:** Deployment  
**Business outcome:** The team can detect basic service problems and restore a usable trip-planning experience after a failed release.

## Requirements

- Provide a basic way to identify service availability and backend/database failures.
- Ensure operational diagnostics do not record bearer tokens.
- Document how to roll back or restore the last known-good application release without unintentionally deleting trip data.
- Communicate service failure through understandable in-product feedback where the traveler is affected.

## Acceptance criteria

- A responder can determine whether the public app and trip-data service are available without inspecting share tokens.
- A failed release has a documented path back to a known-good app version.
- Recovery procedure preserves canonical trip data and is understandable to the person responsible for deployment.
- User-facing failure states do not claim that unavailable changes were saved.
