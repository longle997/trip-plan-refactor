# Issue #4 verification: owner, editor and viewer access

Implemented on the verified Supabase sign-in branch, without changing main or the original app. Ready for review, not deployed.

| Verification | Result |
|---|---|
| Backend regression suite | **33 passed, zero skipped** on real PostgreSQL 17.12 and disposable Supabase Auth 2.199.0. Includes persistence after API restart, actual permission checks, transaction rollback, and revocation while a waiting editor write attempts to acquire the trip lock. |
| Frontend tests, production build | **17 passed, zero skipped**; TypeScript/Vite build passed. Existing directive and bundle-size warnings remain nonblocking. |
| Auth browser regression | **2 passed**, desktop 1280×720 (English) and emulated mobile 390×844 (Vietnamese), with a local SMTP catcher. |
| Collaboration browser integration | **2 passed**, same viewports. Each covered a different synthetic owner and verified editor plus an anonymous viewer in separate browser contexts. Verified granting, activation, clipboard, stale-edit rejection, key rotation, revocation, and reopening four persisted days. |

Only the owner can manage editor grants and rotate view links. Active editors can find and edit their shared trip. Old view links do not grant access after rotation. A revoked editor cannot save or list the trip. No production/travel data or real email was used.

There are no file write routes in this rewrite yet. Storage authorization verification remains part of the first file-enabled ticket (#10); this report does not claim it passed. This work also does not send invitation email or create participant records (#6). Viewports are browser emulation, not physical-device evidence. No hosted Supabase project was changed or verified.
