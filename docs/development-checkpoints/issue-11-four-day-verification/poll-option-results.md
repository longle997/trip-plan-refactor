# Poll option to trip entry · verification

Base: workbook candidate `ac5487c32fe82fc62e82d2c1e328b5f513de848f`. This is one parity repair in #11, not a release sign-off.

- Owner/editor can open an activity, lodging, ride or rental editor from a poll result. The first itinerary day is selected when relevant; only the option name is filled in. Cancel and Back/Forward discard the draft. Saving uses the existing permission checks, validation, and one write. Guests and hidden destinations have no shortcut.
- Test-first: the original run found no option-action button. The first combined test also surfaced an expected revision conflict when one synthetic account was still viewing an older snapshot; the repeat deliberately reloads between alternating accounts, with no relaxation of validation or permission checks.
- Final: 47 frontend tests, 0 skipped, successful build; four Playwright profiles passed (new option-to-entry and existing ballot journey, each 1280×720 English and 390×844 Vietnamese). They used four-day synthetic trips with disposable PostgreSQL and local Supabase Auth. New profiles assert correct routing, focus on Cancel, no writes on Cancel/Back, one explicit Save, no shortcut for viewers, and suppression for hidden destination. No change to backend code or schema; broad backend suite not rerun for this slice.
- Compared collapsed poll and add-activity Figma references and verified the expanded shortcut's behavior against original source; no claim of pixel parity. The existing mobile editor still differs from the original sheet. Private screenshots are excluded from this repository.
- Issue #11 stays open. Next: activity-to-expense. No merge or deployment.
