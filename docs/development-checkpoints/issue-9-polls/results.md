# Issue #9 · General polls and ballots

- Restored the original bilingual voting section, collapsed category cards and poll creation form. Expanded cards show tallies, leaders, progress and each eligible member's result. Includes create, rename/edit, confirmed delete, vote confirmation and owner reset from the desktop and mobile UI.
- Poll membership is the actual trip owner and activated editor accounts, not the contact roster or pending invitations. The first valid vote locks category and choices. A person gets one ballot; an owner may confirm clearing a ballot and an eligible participant can vote again. Stale or duplicate writes cannot replace a ballot.
- Incomplete polls synchronize with current access under the same trip lock. Completed results keep their historical member handles and ballots after a grant is revoked. Completed snapshots reopen and resynchronize only on an explicit owner reset.
- Viewers can read results but cannot vote or change polls. The poll response uses per-poll handles, not raw authentication user IDs or emails. Member labels fall back to localized owner/editor roles. Independent review checked authorization and scoping; reset copy clarifies eligibility after revocation.
- This is general voting, not legacy hotel-specific voting. The original shortcut to turn an option into an itinerary or workspace entry is not implemented here. No merge, deploy, production data or edits to the original design.

## Verification

- 71 backend tests, including real service restart, and 34 frontend tests passed with no skips. Production build passed with existing bundle warnings.
- Four Chromium runs passed: polls and roster/navigation at 1280×720 desktop EN and 390×844 touch mobile VI. Disposable PostgreSQL and GoTrue backed a four-day trip with distinct confirmed owner/editor identities and a separate anonymous viewer. Verified create, option selection, duplicate denial, owner reset/revote, editor completion, reload, and retained completed membership after revocation.
- Compared the original Figma voting and create screens at both viewports. Current styles retain the language picker and new role-safe controls; minor icon/spacing differences are not claimed to be pixel matched. Synthetic only; no physical device or hosted service check.
