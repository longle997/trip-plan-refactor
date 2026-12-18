# P6-03 — Mobile dialogs, forms and media

**Status:** Proposed

**Outcome:** Travelers can complete editing, sharing, fund and image workflows on phones without losing their place or data.

## Scope

- Check sign-in/sign-up/recovery, trip creation, activity/section editing, sharing, fund initialization/correction/top-ups and import dialogs on phone-sized screens.
- Keep fields, labels, validation messages and save/cancel/close actions visible or reachable via dialog scrolling, including short viewports and when the on-screen keyboard is open. Avoid unintended background scrolling and clipped content.
- Check trip covers, expense receipt images and hotel galleries, including previous/next controls and long image lists. Keep image previews within the screen and retain accessible names.
- Preserve existing validation, optimistic UI feedback, stale-revision handling, ownership and viewer restrictions. A failed upload or save must not appear successful or replace saved data.

## Acceptance criteria

1. On tested phone viewports, users can open, fill, validate, submit or cancel core dialogs, and reach every action by touch and keyboard.
2. Dialog focus enters on open, stays within while open, and returns appropriately on close; errors remain visible and actionable.
3. Fund values, top-up dates, gallery navigation and image replacement behave consistently with existing requirements; failed operations preserve previously saved data.
4. Dialogs and media remain usable at desktop widths; no real user data is changed during testing.

## Dependencies and evidence

Use P2-03, P2-04 and P5-03 R-03–R-07 and R-10 as behavioral sources. Emulated keyboard behavior must not be presented as a physical-device test.
