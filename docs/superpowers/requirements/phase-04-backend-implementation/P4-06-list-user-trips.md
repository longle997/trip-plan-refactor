# P4-06 — List trips for the signed-in user

**Phase:** Backend Implementation  
**Status:** Proposed  
**Business outcome:** The home page can securely retrieve trips a traveler owns or can edit.

## Requirements

- Provide an authenticated trip-list endpoint, proposed as `GET /trips`, for [P2-05](../phase-02-frontend-implementation/P2-05-my-trips.md). Verify the Supabase access token on the backend and derive the user identity from it, never from a client-supplied user ID or email.
- Return trips owned by the user and trips for which they are an active editor, with one entry per trip. Include the trip ID, title, optional start date, and the user's `owner` or `editor` role. Define the exact response schema and ordering as part of implementation.
- Apply the existing verified-email pending-invitation activation rules before deciding editor membership. Exclude pending, revoked, deleted, and unrelated trips. A view-link token alone does not grant inclusion in this list.
- Return only the information needed by the home page. Do not return view tokens, member lists, trip contents, credentials, or another user's private data. Enforce authorization server-side and disable caching of authenticated responses.
- Reject missing or invalid credentials. Handle expected database and authentication errors without leaking sensitive details. Support a practical bounded or paginated response if needed, and document the contract used by the frontend.

## Acceptance criteria

- A signed-in owner receives their trip; an active editor receives their shared trip once with the correct role. Results persist across sign-out and sign-in.
- An unrelated user, a user with only a view link, a pending or revoked editor, and an unauthenticated caller cannot obtain a trip from the list through that access alone.
- After a trip is created, deleted, or membership changes, subsequent authorized requests reflect the current state. A verified matching invited user receives access according to the existing activation rules.
- Integration checks cover owner/editor inclusion, deduplication, missing and invalid credentials, pending and revoked access, cross-user isolation, and omission of sensitive fields.
