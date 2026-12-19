# Issue #3 verification report

Plan revision 1 approved on Dec 19, 2026. Implementation is ready for review; it has not been merged or deployed.

## Verified

| Check | Result |
|---|---|
| Backend: `python -m unittest discover -s tests` in `backend/` | **28 passed, 0 skipped** on real PostgreSQL 17.12; includes AC2 authorization and four-day persistence across two real API processes. |
| Frontend: `npm test` in `frontend/` | **16 passed, 0 skipped**. |
| Frontend: `npm run build` in `frontend/` | **Passed**. Existing directive warnings and a main-bundle size warning are nonblocking. |
| Playwright: `frontend/scripts/auth-qa/browser.py` | **2 passed** on Chromium: English desktop 1280×720 and Vietnamese emulated mobile 390×844. Real official Supabase Auth v2.199.0 and loopback SMTP; two synthetic accounts, never external email. |
| Four-day trip privacy | A verified owner could reopen their four populated days after reauthenticating. A second verified account could neither read the first account's trip nor rotate its share link; signed-out access and writes were denied. |
| Account and session flows | Initial signup email and resend, verified email callback, sign-in, sign-out, replay rejection by the API, password recovery, old password rejection, invalid/missing callback handling. No live accounts. |
| Migration | Version 3 preserves former demo trips without assigning them to real accounts. Former demo cookies and share links cannot open those trips. |

Screenshots were visually checked at both viewport sizes. Only synthetic trip
data is shown; no credentials, mail links or raw Auth logs were published.

## Limits and follow-up

- No hosted Supabase or production deployment tested or changed. PostgreSQL access to Auth sessions needs a distinct read-only role and an explicit SELECT policy because row-level security is enabled.
- Mobile was browser emulation, not a physical phone. Email was delivered to a local SMTP catcher, not an external provider. Real mailbox deliverability and the release environment are not verified.
- The old credential-free Playwright runner is not a valid auth test and was not rerun. Backend import/share and frontend parsing were covered by their regression suites. Editor collaboration is issue #4; legacy demo data ownership mapping is intentionally separate.
