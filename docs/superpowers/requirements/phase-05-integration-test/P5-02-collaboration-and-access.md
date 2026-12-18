# P5-02 — Verify collaboration and trip access

**Phase:** Integration Test
**Sources:** P2-04, P4-01, P4-03, P4-04
**Outcome:** Owners, editors and viewers receive only their authorized access while concurrent edits remain safe.

| ID | Scenario / action | Expected result |
|---|---|---|
| C-01 | Owner creates a trip, adds a verified editor by email and opens it from another session. | Owner has owner controls; the invited user has editor access; each sees persisted data. |
| C-02 | Guest and unrelated signed-in user open a current view link. | Both receive view-only access; a link alone grants no editing, voting, membership, rotation or deletion rights. |
| C-03 | Call read/write/upload/vote/membership/rotation/delete APIs as guest without a valid key, invalid key, unrelated user or with a key from another trip. | Unauthorized access is denied, no trip content is disclosed and no mutation occurs. |
| C-04 | Editor saves trip changes and votes, then attempts owner-only membership, link rotation and deletion. | Allowed edits and own vote persist; owner-only actions are denied. |
| C-05 | Owner removes an editor while that editor's trip is open; try subsequent reads and writes. | Revoked access stops; pending requests recheck authorization; the trip disappears from the editor's refreshed list. |
| C-06 | Owner cancels link rotation, then confirms it. Test old and new links, including private images. | Cancel preserves access; rotation invalidates the old key, new key gives viewer access, and owner/editor access and trip content remain intact. |
| C-07 | Reload after the raw owner link is no longer available; request a link again. | UI explains reissuing invalidates the prior link; a newly issued raw key is shown once and stored only as a hash. |
| C-08 | Open two authorized sessions; make a change in one and wait for polling in the other. | The second session observes the committed change under normal conditions. |
| C-09 | Submit conflicting edits from stale revisions, including fund edits, deletion, membership, rotation and Excel replacement. | Stale write is rejected; no partial update or silent overwrite; user can refresh and retry. |
| C-10 | Make concurrent membership revocation, link rotation and content writes. | Trip-lock and revision discipline prevents revoked/obsolete access from committing after the relevant change. |
| C-11 | Change a hotel vote while another editor saves a whole trip; attempt to forge another user's vote. | Other users' votes survive unrelated saves and cannot be forged. |
| C-12 | Inspect sanitized API responses, logs and analytics for normal and failed requests. | View keys, access tokens, passwords and unrelated private trip information are absent. |
| C-13 | Verify requested global administrator against a disposable test environment. | Confirm the configured administrator's approved owner-like cross-trip permissions and that an ordinary nonmember has no such access; do not use a known default password as a production secret. |

**Acceptance:** Document actual results for both browser flows and direct API denial tests. A signed-in user is not automatically an editor; view-only links never authorize mutations.
