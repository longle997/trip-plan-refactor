# P3-02 — Implement durable storage and access-token records

**Phase:** Database Design and Implementation  
**Business outcome:** Authorized travelers can reopen and collaborate on a trip across devices, and the owner can rotate its view link without losing trip contents.

## Requirements

### Durable data and concurrency

- Persist canonical trip content and related records in shared storage; browser-local recent links and display preferences are convenience data only. Maintain stable trip identity and revision across reloads and devices.
- Support revision-checked mutations and atomic trip updates. A stale edit, fund initialization/top-up, delete, or Excel replacement must be rejected or handled under an explicitly defined conflict policy; it must not silently overwrite newer data. Ensure all database changes for an accepted replacement commit together or roll back together.
- Support the owner-only confirmed deletion of a trip and its related records, with stale revision protection. Define and implement a reliable attachment cleanup lifecycle, including retries or reconciliation where object storage and database transactions cannot commit atomically.
- Apply schema changes consistently and repeatably in supported development and deployment environments. Plan migration and rollback or recovery for existing records.

### Access, sharing, and files

- Persist or integrate verified owner and editor identities separately from the trip's People roster. The owner manages editor membership; editor authorization and owner-only operations must be checked by trusted backend logic and/or enforceable storage policies. A valid share link permits viewing only.
- Persist only a secure hash of the cryptographically random view token for token validation; do not write plaintext tokens to database records, logs, or analytics. Rotation must invalidate the previous token immediately while preserving trip data, memberships, votes, fund, and attachments.
- Protect receipt, hotel-photo, and cover-image content and metadata with trip-scoped access. A valid viewer must be able to view permitted images, while unauthorized users cannot retrieve them. Define object storage ownership, access URLs, expiration/refresh, orphan cleanup, and removal/replacement behavior with the backend; do not assume a database transaction can delete remote objects atomically.
- **Accepted link-recovery decision:** a one-way hash cannot reconstruct a prior view URL. When the raw token is unavailable, the owner reissues a new link and the old link stops working. The frontend must explain this behavior; plaintext tokens are not stored in database records.

## Acceptance criteria

- Authorized owners and editors can reopen persisted content in another session or device; a valid view link can read permitted content but cannot modify it. Missing, invalid, rotated, or unauthorized credentials cannot expose trip content or files.
- Replacing the view-token hash invalidates the old link and preserves all trip content and membership; rotation is restricted to the owner. Token material is absent from database records, logs, and analytics under the chosen design.
- Concurrent and stale writes, confirmed imports, fund changes, and trip deletion are exercised against the real integration. A rejected or failed update leaves the prior committed state intact and does not overwrite another user's changes.
- Receipt, cover, and hotel-photo references and accessible content survive reload; replacing or deleting them follows the documented lifecycle without leaking cross-trip data. Database/object-store partial failures and cleanup are tested.
- Schema migrations are repeatable, and data recovery or rollback procedures are documented and tested in the supported deployment environment.

## Dependencies and unresolved contracts

The existing frontend adapter proposes trip, membership, view-link rotation, and signed-upload operations, but Phase 4 must establish authoritative API payloads, revisions, roles, attachment delivery, and link recovery. Fund and Excel replacement behavior likewise require backend support and validation. No backend or cross-device persistence is claimed by this ticket until implemented and verified.
