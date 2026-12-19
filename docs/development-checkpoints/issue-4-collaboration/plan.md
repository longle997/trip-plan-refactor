# Issue #4: Sharing and permissions

Baseline: verified sign-in PR #13, commit `8adbd8beec527e4ae34895ca4217a97fbae11e86`. The work is separate from the sign-in PR; neither is merged or deployed by this work.

1. Store editor grants by normalized email; only an authenticated, confirmed account with the same server-verified email can activate a pending grant. Once activated, bind to its stable account ID; no implicit transfer by changing email. Owners grant/revoke access themselves; the app sends no invitations.
2. Authorize owner/editor reads and activity/import writes and restrict membership changes and link rotation to owners. Share links remain read-only. Recheck write access under the existing trip lock; membership changes and itinerary edits serialize. Read role, view key, revision and activities from one database snapshot.
3. Restore the original owner share dialog's separate copy/rotate and manage-access controls in English/Vietnamese. Editors can list and edit their shared trips, but do not see owner controls. Keep role-sensitive defaults conservative and revoke outstanding access promptly on the next request.
4. Test the permission matrix and revocation/rotation with PostgreSQL, then verify two authenticated accounts and an anonymous viewer in separate Playwright contexts, desktop and emulated mobile. Preserve original layout and use synthetic four-day data. There is no file write endpoint in this rewrite yet; verify viewers have no file-write surface now, and defer storage-specific verification until that feature exists.

Out of scope: hosted deployment, real invitations/mail, production data, unrelated feature UI, migration of legacy owners, and creating trip participants (tracked separately in #6). Publish a tested branch and report. Keep the original repo read-only.
