# P4-01 — Secure trip creation and access

**Phase:** Backend Implementation  
**Business outcome:** Signed-in travelers can create trips, and authorized members or view-link holders can access them.

## Requirements

- Authenticate users using Supabase Auth; verify access tokens on the backend rather than trusting client-provided identity. A verified user creates a trip and becomes its owner.
- Authorize owners and members to read; authorize an unauthenticated or nonmember visitor to read only when the current view token is valid for that trip. View tokens never grant edit, vote, membership, rotation, or deletion permissions.
- An owner can manage editors and delete the trip. Editors can update trip content and vote. The traveler roster and free-form payer names do not grant access.
- Return no trip contents to unauthorized users. Keep tokens out of logs, analytics and other users' responses; scope all access to the requested trip.
- Support the frontend's proposed `{trip, role}` response and `Authorization` and `X-Trip-View-Key` headers, subject to explicit integration contracts.

## Acceptance criteria

- A signed-in user creates a trip, opens it as owner and can add or remove authorized editors.
- Valid view links provide read-only access; invalid or rotated links and unauthenticated users without a valid link cannot access trip content.
- A viewer cannot mutate or vote through direct API requests. Another trip's token or membership cannot grant access.
- An owner's deletion is revision-checked; a non-owner cannot delete a trip.

## Pending editor grants

An owner may add an email before that person signs up. The backend records the grant as pending and activates it only after verifying the signed-in identity and a unique matching confirmed email. The user selected this behavior for the current implementation.
