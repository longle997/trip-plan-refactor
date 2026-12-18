# P6-04 — Mobile verification and release evidence

**Status:** Proposed

**Outcome:** The team can judge mobile readiness from reproducible evidence and known limitations.

## Scope

- Establish a safe test setup using isolated demo or disposable integrated data. Record browser, OS/device or emulator, viewport, build/commit and fixture; do not capture credentials or private trip data.
- Exercise representative narrow and common phone widths, such as 320, 375, 390 and 430 CSS pixels, plus landscape and desktop regression checks where supported.
- Cover home, sign-in, trip list, workspace navigation, mobile cards and expandable details including expense receipts, horizontally scrollable custom-section tables, edit/delete controls, fund, sharing, media, validation, failures and recovery. Compare card details and custom fields with desktop tables; verify owner/editor/viewer differences where a disposable integrated environment is available.
- Check keyboard and visible focus, card expansion state, actual tap-target dimensions, dialog scrolling, table row identity and last-column access, and browser zoom. Test core create, edit, share and delete journeys on at least one physical phone before claiming physical-phone readiness.
- Run appropriate frontend regression tests and build. Report PASS, FAIL, BLOCKED or NOT RUN per scenario, with reproduction and safe evidence references; record real-device versus emulated results separately.

## Acceptance criteria

1. Each P6-01–P6-03 acceptance criterion maps to a recorded scenario and result; reproduced defects have clear steps and retest evidence or are documented as release blockers.
2. At least one narrow and one common phone viewport, a landscape viewport, and desktop behavior are checked in an actual browser; any unavailable environment is explicitly recorded.
3. Physical-phone create, edit, share and delete workflows are tested before claiming physical-phone readiness. If a phone is unavailable, those cases remain NOT RUN and no full mobile sign-off is claimed.
4. No test mutates real user trips or production access, and evidence contains no passwords, tokens or private information.

## Existing evidence and limitation

The supplied Chrome report covers the home page, opening one trip and switching itinerary to members at 390 × 844. Its target-size finding predates a CSS follow-up, which still needs a rendered-size and touch-scrolling check. Existing unit tests and builds do not prove mobile usability. Use [P5-03](../phase-05-integration-test/P5-03-responsive-and-recovery.md) for detailed recovery and accessibility scenarios.
