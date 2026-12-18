# P4-05 — Email and password authentication

**Status:** Proposed

**Business outcome:** Travelers can create an account with a verified email and return later by signing in with their email and password.

## Requirements

- Present two clear choices on the frontend: **Sign in** with email and password, or **Sign up** with email and password. Show actionable validation and failure messages without exposing passwords or tokens.
- Use Supabase Auth for account creation, email verification, password sign-in, sessions, and sign-out. Do not implement a separate password database or send passwords to the TripPlan backend.
- Send a verification email after sign-up. An unverified account must not be treated as signed in or gain trip permissions; allow the user to request another verification email when appropriate. Provide clear feedback for invalid credentials, unverified accounts, and expired or invalid verification links.
- After successful sign-in, retain and refresh the Supabase session using its supported client behavior. Send the access token to the backend for authenticated operations; the backend must verify it and continue to enforce trip owner/editor/viewer permissions. Signing out clears the active session.
- Preserve existing Supabase accounts and trip access. A pending editor invitation becomes active only after the matching email is verified. A user who creates a trip remains its owner after signing out and signing in again.
- Preserve the shared-trip return flow after authentication where supported; a view-only link must not grant editing rights.

## Requested administrator bootstrap

- The requested initial administrator account is `admin@email.com`, with initial password `Ahihi123!@#`, created automatically when the database migration runs.
- Use a supported Supabase Auth provisioning mechanism. The bootstrap must be repeatable: rerunning setup must not duplicate the account, reset an existing password, or overwrite existing users. Document how the bootstrap marks or verifies the account and how its administrator role is assigned.
- **Security and environment decision required before implementation:** the requested password is now documented and cannot be treated as secret. A known default password must not silently create a privileged account in a deployed environment. Determine whether this fixed account is limited to local development and tests, with production provisioning using a separately supplied secret and explicit authorization. If migration-based provisioning is unsuitable, agree on an equivalent automatic bootstrap step rather than writing unsupported Auth internals directly.
- **Role decision required:** define what “administrator” means in TripPlan, how it differs from a trip owner, and what permissions it grants. Do not infer global access to all trips from the account name.

## Acceptance criteria

1. A new user can sign up with email and password, receives a verification email, and cannot access protected trip operations before verification.
2. After verification, the user can sign in, create a trip, sign out, sign back in with the same credentials, and open that trip as its owner using its URL.
3. Invalid credentials and invalid or expired verification links do not sign a user in, and the interface explains what to do next.
4. A user invited before sign-up gains the intended editor access only after verifying the matching email. View-only links remain read-only.
5. The agreed administrator bootstrap creates the specified account in its approved environment, is repeatable, and does not alter an existing account's password or privileges on rerun.
6. Passwords, privileged Supabase keys, and session tokens do not appear in frontend source, logs, or API responses other than the standard Supabase Auth session exchange. The documented initial password must not be used as a production secret.
7. Automated checks cover sign-up and verification, sign-in and sign-out, returning owner and invited editor access, invalid credentials, and repeatable bootstrap. Verify the complete flow against an isolated Supabase environment.

## Related usability follow-up

The signed-in home-page trip list and its authorized backend endpoint are specified separately in [P2-05](../phase-02-frontend-implementation/P2-05-my-trips.md) and [P4-06](P4-06-list-user-trips.md).
