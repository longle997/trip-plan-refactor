# PR #17 visual parity follow-up

Compared the same six populated sections using the same synthetic Vietnamese Tokyo and Kyoto four-day trip: lodging, rides, rentals, check-in, food, and a custom table. The before/after evidence uses real Chromium captures at 1280×720 and 390×844 against the approved original frames.

- Matched the shared structure more closely: compact top bar and trip switcher, more faithful cover crop/fade, date and true member count, grouped desktop sidebar and mobile section dock. The title chevron opens working section settings, and the desktop sidebar uses the existing Create Trip flow.
- Check-in and Food now have cards on both screen sizes, with contextual search and counts; Food shows a visited badge, price and hours together.
- Restored vehicle badges, grouped time and date details, the rental-specific heading, and fuller-width section tabs. Lodging and the custom table use compact tools and preserve horizontal scroll and touch actions.
- Independent review found undersized top-bar hit targets. Enlarged their actual pointer area without enlarging their visible pills. Verified in the mobile browser.
- Intentional differences remain: language switch, current role-safe controls, small icon/spacing differences, and items tracked in later tickets: photos/receipts (#10), Expenses (#8), and Polls (#9). No pixel-perfect claim.

No backend, production, source Figma or original-repository changes. No merge or deployment.

## Checks

- 12 current screen pairs inspected: six populated states at two viewports.
- 57 backend tests and 27 frontend tests passed with no skips; production build passed.
- Four real-browser profiles passed: sections and roster/navigation at both desktop and mobile. Checks covered role-safe viewing, persistence, custom-table actions, no header control overlap in English/Vietnamese, and expanded mobile header hit targets.
