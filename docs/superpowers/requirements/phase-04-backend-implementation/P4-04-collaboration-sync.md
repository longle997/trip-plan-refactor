# P4-04 — Synchronize collaborators and protect data

**Phase:** Backend Implementation  
**Business outcome:** Authorized travelers see saved changes across sessions without silently overwriting concurrent edits.

## Requirements

- Support frontend polling so authorized viewers and members can discover committed changes within a few seconds under normal conditions.
- Verify an owner/editor's authenticated identity and membership for writes; verify the current view token for a link-only read. Recheck authorization after taking the shared trip lock for mutations.
- Require the current revision for destructive or content mutations. Reject stale requests so the frontend can refresh and ask the user to retry; do not promise last-write-wins for conflicting writes.
- Preserve private data and tokens in errors, logs, analytics and responses. No offline editing or version-history interface is required for the first version.

## Acceptance criteria

- Saved changes appear to another authorized browser through polling after backend integration.
- Stale writes are rejected without changing committed data. A revoked editor cannot continue editing; a rotated link cannot authorize new viewer reads.
- Simultaneous membership changes, edits and link rotation honor a common locking and authorization order.
- Failed synchronization provides an understandable error without exposing trip contents to unauthorized users.
