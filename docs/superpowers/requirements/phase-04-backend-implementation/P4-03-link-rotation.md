# P4-03 — Rotate view links and invalidate prior access

**Phase:** Backend Implementation  
**Business outcome:** The owner can replace a view link while preserving trip data and editor access.

## Requirements

- Only the authenticated trip owner can issue or rotate the view link. Generate a cryptographically random token and store only its secure hash; never log the raw token.
- A valid current link authorizes viewing only. Rotation replaces the stored hash atomically, invalidates the old token and returns the new raw token to the owner.
- Because a hash cannot reconstruct a previously issued token, reissue/rotate when the owner needs a new link after the raw token is no longer available. Update the frontend flow to explain that previous links stop working; do not invent token recovery from the hash.
- Preserve trip content, editor memberships, votes, fund and attachments through rotation. Use the same trip lock and revision discipline as access changes.

## Acceptance criteria

- The replacement link grants view-only access to the same trip; the old link can no longer grant access.
- A viewer, editor who is not the owner, invalid token holder or obsolete request cannot rotate the link.
- Rotation leaves trip content and member access unchanged. Raw tokens are absent from database records, logs and analytics.
