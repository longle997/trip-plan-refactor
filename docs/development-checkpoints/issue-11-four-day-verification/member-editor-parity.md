# Guest and Editor member dialog

Issue #11, Dec 21, 7 p.m. Vietnam run. Product commit `c0cb28f22655c581b6f623f9ff031118ae897d6e`, tree `fd2a9703927799cb8891b5cbf2e771965e493796`. Local only.

- Add member now has the original Guest and Editor choices. Only owners see the editor-grant choice. The editor path creates a pending grant, accepts an existing member from the same trip, or adds a roster record after the invited account is verified. Existing Share controls remain compatible.
- A linked record keeps its identity, details, and finance history. Revocation removes access, not roster data. Roster removal unlinks the member, not the grant. The public trip view does not publish invite addresses or phone numbers.
- Migration 16 rejects lossy rollback, and the existing authorization and revision semantics still apply.
- Frontend: 49 unit tests passed, no skips, and production build passed with existing bundler warnings.
- Backend: 94 passed in the full 95-test run; the fixture-dependent Auth restart was skipped in the broad run and then passed separately.
- Focused Playwright passed on both 1280×720 and 390×844 using disposable PostgreSQL and verified Auth accounts: guest add, owner-only grant, real linked activation and revocation, privacy restrictions, focus return, and zero horizontal overflow. The broader navigation harness did not finish (local Auth outage on one attempt and an unrelated roster removal UI assertion on a retry); full app-wide integration is not certified.
- Four canonical screenshots were captured and manually reviewed at the correct locale and sizes across two same-tree runs with zero recorded page errors. The four reference states are D35/D36/M35/M36. The original tab choices, helper text, field order, and submit action are now available. Empty required fields keep Submit disabled; small focus/border/spacing differences remain (mobile sheets start about 22 px and 15 px lower).
- This is a targeted slice. The full 106-state rerun and complete four-day integration remain open. No push, PR, or deployment.

Supabase [user metadata guidance](https://supabase.com/docs/guides/auth/managing-user-data?language=js) informed the boundary: the optional account name is display text, not authorization.
