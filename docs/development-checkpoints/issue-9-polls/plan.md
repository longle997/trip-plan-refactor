# Issue #9 · General trip polls and ballot permissions

Base: verified #8 head. Use the existing Auth integration, trip role/revision lock and approved desktop/mobile voting and add-poll design states (D13/D44 and M13/M44).

1. Persist separate poll, option, participant and ballot rows. Eligible people are the actual owner and verified active editor accounts, not the contact roster or pending invites. Scope every option, member and mutation to its poll/trip, and don't expose authentication IDs or emails in poll responses.
2. Preserve the original rules: one ballot per participant; actual owner can confirm reset and the voter may submit anew. The first ballot locks category and options, though the title can still be corrected. Incomplete polls synchronize membership after access changes; completed snapshots survive. Signed-out and viewer links read results only.
3. Restore bilingual section and poll forms, expandable cards, progress/tallies, owner reset and safe role-aware editing. Keep the current workspace shell, focus behavior and touch access; don't reintroduce legacy standalone hotel voting.
4. Test first, then verify the actual UI with distinct confirmed synthetic accounts, four-day trip, desktop and touch-mobile, reload, completion/reset, denial, revocation, and independent review. No merge, deploy or production data.
