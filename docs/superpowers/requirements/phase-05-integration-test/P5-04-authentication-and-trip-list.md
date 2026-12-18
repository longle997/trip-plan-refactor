# P5-04 — Verify authentication and the user's trip list

**Phase:** Integration Test
**Sources:** P4-05, P4-06, P2-05
**Outcome:** Users can verify their email, return to their trips and see only trips they own or edit.

| ID | Scenario / action | Expected result |
|---|---|---|
| A-01 | Sign up with email and password, inspect the test mailbox and attempt password sign-in before verification. | Verification email arrives; unverified user cannot gain an authenticated trip session or protected access. |
| A-02 | Follow a valid verification link; sign in, create a trip, sign out and sign in again. | The same account and trip ownership persist; the trip appears once on the home list and opens without a saved URL. |
| A-03 | Try incorrect password, unverified email, expired/invalid verification link and resend verification. | No unauthorized session; actionable feedback and appropriate retry/resend behavior. |
| A-04 | For an existing email-link account with no password, request recovery, follow the email link, set a password and sign in again. | Account identity and access are retained; the recovery form opens even if callback processing finishes before UI subscription. |
| A-05 | Refresh a valid session, sign out, and test expired, invalid, malformed and missing access tokens against protected API routes. | Valid sessions continue according to Supabase behavior; invalid or absent credentials cannot access protected data. |
| A-06 | Start sign-up or sign-in from a shared-trip route and complete verification in the same browser; try a different browser/device. | Return to the intended trip where supported; if route restoration is unavailable, the user can reopen the shared link without granting edit access. |
| A-07 | Owner invites an unregistered email; inspect before verification, then sign up and verify with that same email. | Invitation remains pending until a unique matching confirmed identity exists, then activates as editor; other or unverified accounts do not gain access. |
| A-08 | Request the trip list as owner, active editor, unrelated user, pending/revoked editor and guest with a view key. | Only owned and active-editor trips appear once, with correct role, title and optional date; viewer link alone does not list a trip. |
| A-09 | Create, delete, grant and revoke access, then refresh the corresponding lists; switch accounts with delayed responses. | Lists reflect current authorized state; no stale previous-account data is displayed. |
| A-10 | Inspect list and error responses for private contents, members, view tokens, credentials and cross-user data. | Only the required list fields are returned, authenticated responses are not cached, and errors reveal no secrets. |
| A-11 | In a disposable environment, run approved administrator bootstrap twice and repeat with a pre-existing matching account. | Correct approved role is provisioned only where authorized; rerun does not duplicate or reset an existing user's password or grant privileges merely by email match. |
| A-12 | Compare migration target with bootstrap API/database targets using mismatched local/remote settings. | The combined local wrapper refuses an unsafe mismatch; any separately run non-local provisioning is explicitly authorized and targets are verified. |

**Acceptance:** Real Auth email, confirmation, sign-in, recovery, invitation and trip-list paths have recorded results. Never put actual credentials, email links or tokens into evidence.
