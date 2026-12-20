# Figma visual parity, issue #11

Visual parity is release work, not inferred from functional tests. The approved reference is the original clickable TripPlan design, not the current rewrite. Do not edit the reference or original repository. This checkpoint does not authorize a merge or deployment.

## Representative changes

- Mobile itinerary: pin Add day and Add activity directly above the dock. Move secondary actions (trip/day settings, columns and Excel import) behind the labeled itinerary tools disclosure on mobile; keep them visible on desktop.
- Mobile members: pin Add member, add initials and contact rows, and disclose edit/delete actions per member. Do not expose viewer contacts or edit controls.
- Activity forms: use a bottom-aligned, full-width sheet on mobile and keep the centered desktop dialog. Match field order and action placement; preserve revision checks, cancellation, keyboard focus, unsaved custom fields, and poll prefills. The day field displays the existing schedule assignment; cross-day reassignment is not part of these presentation changes.

## Full verification still required

The reference file has 53 canonical desktop and 53 canonical mobile states, excluding QA variants. Map each to a reproducible browser state in a private ledger; use matching synthetic data, roles, scroll state, Vietnamese locale, and 1280×720 / 390×844 viewports. Run English mobile overflow checks. Record separate functional and visual outcomes per state; a passing route or unit test does not prove visual parity. Do not publish private Figma links or screenshots into the repo.

The opening batch targets desktop/mobile itinerary, members and Add/Edit Activity. Shared shell artwork framing, mobile language and share controls, individual activity cards, and other screens and modal states are not accepted merely because this batch passes. Check section screens, all editable/share/Excel/error states, and dialog and keyboard regressions. Carry forward original functionality gaps (including activity-to-expense) rather than mock controls to match a frame. No pixel-perfect or release sign-off claim from these samples.

## Evidence for this checkpoint

- Baseline mobile activity dialog measured 358 px wide and ended at y=721 on a 390×844 screen. The new form fills the viewport width and ends at y=844.
- On the current change, Playwright passed the targeted suite at 390×844 Vietnamese, 1280×720 Vietnamese, and 390×844 English on disposable Auth and PostgreSQL. It checked Add/Edit Activity, cancel with unchanged API state, focus restoration, pinned mobile Member Add, and no document-wide horizontal overflow.
- All 47 frontend unit tests and the build passed. The wider browser regression suite is separate from that result.
- Image comparisons confirmed the revised bottom sheet and mobile actions, not pixel parity. Activity day/time presentation and delete affordance, member heading/spacing, and shared workspace chrome still differ. Continue the screen-by-screen audit before requesting visual sign-off.

## Shared workspace pass (Dec 20)

- Render the original workspace mark, compact mobile Share label, and five equal slots across the mobile dock. The remaining tabs are still scrollable. Keep the language picker accessible, even though the original references do not show it.
- Place the desktop breadcrumb, trip switch, language picker, sign-out and Share in one flow so the controls no longer overlap. Section navigation preserves heading focus without shifting the cover off-screen.
- Match the roster heading, mobile contact cards, and desktop table structure (number, avatar/name, phone and actions). Keep roster contact and edit controls out of viewer pages; retain the permission explanation in the member editor. Do not add nonfunctional controls just to match a screenshot.
- Add browser assertions for the five-slot dock, distinct header controls, Share/focus, section navigation, locale switching and width at 320 px. The baseline failed the first rule: five 70 px items left a partial sixth item at 390 px. The intended corrected width is 78 px.
- Still open: itinerary row and desktop controls, workspace banner differences in viewer states, and the rest of the frame-by-frame sweep. Keep the draft open and use the consolidated scan for user review.
