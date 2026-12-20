<!-- PLAN-CONTRACT-START -->
# Plan: Supabase sign-in for TripPlan

Revision: 1  
Based on: [Issue #3](https://github.com/longle997/trip-plan-refactor/issues/3), main at `e164395e9f238de28579be47c4dd7cadb75e7257`, and original TripPlan sign-in and recovery behavior.

## Goal and scope

Replace credential-free demo sign-in with Supabase email and password. Keep the original sign-in, account creation, verification resend, and password reset experience in Vietnamese and English. Preserve private trip ownership and existing read-only share behavior. No production access, deployment, default admin, data import, or editor invitation changes (#4).

## Files to change

| Paths | Change |
|---|---|
| `frontend/src/features/session/`, `frontend/src/shared/lib/{api,messages}.ts`, `frontend/src/app/main.tsx`, its existing header consumers, `frontend/package*.json` | Pinned official Supabase JS client; bilingual forms and return handling; authenticated API client. |
| `backend/tripplan/{endpoints,services,repositories,models,utils}/`, `backend/tripplan/main.py`, `backend/pyproject.toml` | Resolve verified identity and enforce active sessions and owner-only app actions; remove credential-free owner sign-in. |
| `backend/tripplan/repositories/sql/`, `backend/tests/`, `frontend/tests/`, `frontend/scripts/` | Add owner binding and scoped reads/writes; cover multi-account and browser flows with disposable data. |
| `README.md`, `backend/README.md`, `docs/development-checkpoints/` | Document safe startup configuration, test setup, rollout limitations, and verification. |

## Implementation sequence

1. **Auth provider:** Start an isolated real Supabase Auth service with a local mail catcher and disposable PostgreSQL. Try the official local stack first where Docker is available; this cloud checkout has no Docker socket. Otherwise verify a pinned official Auth image can run standalone with a disposable mail catcher. Make local provider setup repeatable; if no real provider can run, don't substitute mocks for release evidence.
2. **Backend:** First test signed-out denial and separation between two authenticated accounts. Use Supabase's documented identity/JWT verification with established libraries, and require the verified session to remain active in `auth.sessions` through a read-only, least-privilege path; don't expose that table through the browser or Data API. Bind ownership to stable Supabase user IDs. Scope trip list, detail, edits, import and share rotation. Leave old demo rows unassigned and inaccessible through signed-in owner routes; no account receives them by logging in first. Exclude legacy demo links from the migrated app rather than transferring unknown access. No fallback from broken Supabase configuration to demo sign-in.
3. **Frontend:** Use the pinned Supabase JS client for sign-in, sign-up, resend, sign-out and password recovery. Use PKCE and allowlisted callback targets; keep passwords out of the TripPlan API. Preserve original visual patterns and both languages. Show actionable failure and expiration states; keep recovery separate from private trip navigation. Ensure browser history and cached owner views do not display private data after sign-out.
4. **Verify:** Run backend/frontend regression and build, then exercise real local email links and browser journeys with a populated four-day test trip. Preserve screenshots without email links, tokens, or passwords. Review ownership, session revocation and provider failure handling before opening a review PR.

## Risks and decisions

This is high-impact account access work. Restore the original authentication screens, not a redesigned login. Reuse the existing shadcn dialog, inputs and shared tokens; check entry points on home and trip pages, including keyboard navigation and the mobile layout. App data and Auth session checks must fail closed when their dependencies are unavailable. New trips belong only to the creator; viewers keep read-only access to explicitly shared new trips. Document that legacy data needs a separately approved ownership mapping before migration to real users. No production account provisioning or configuration in this ticket.

## Proof

- **AC1:** A disposable account signs up, is denied owner access before email verification, can request a resend, verifies via actual mail, signs in, and recovers using an actual reset email. Incorrect credentials, expired/invalid returns, and recovery failures do not grant trip access.
- **AC2:** Signed-out requests cannot list private trips or write. Two verified accounts do not inherit each other's trips. A four-day trip remains available to the same owner after a sign-out/sign-in cycle. Read-only share behavior remains read-only.
- **AC3:** A signed-out session is refused by the TripPlan API. Sign-out and inaccessible provider/session storage fail safely. No credentials, recovery links, or privileged API keys in code, logs, client bundle, or screenshots.
- **AC4:** Run backend `python -m unittest discover -s tests` from `backend` against disposable PostgreSQL; run `npm test` and `npm run build` from `frontend`; exercise both languages in Playwright at 1280×720 and 390×844, and record which test data, browser and provider were actually used. Test-first for behavior changes. Never mark a skipped provider or browser check as passed.

## Approval scope

Approve revision 1 for implementation on `issue-3/supabase-auth` in the refactor repository, touching only the paths above and isolated test configuration. No changes to main, the original repository, production, or private design files. This approval does not authorize a merge or deployment.
<!-- PLAN-CONTRACT-END -->

## Execution journal

Discovery: #2 merged. Verified main's tree matches the tested PostgreSQL tree. Confirmed the original app has password sign-in, sign-up, verification resend and recovery. No application code or tests changed during discovery. Awaiting revision 1 approval before edits.

Revision 1 approved in ChatGPT at 17:38 Vietnam time. Implemented in the designated branch; the approval contract above is unchanged. See [the verification report](results.md) for the executed tests, disposable environment, and remaining rollout limits.
