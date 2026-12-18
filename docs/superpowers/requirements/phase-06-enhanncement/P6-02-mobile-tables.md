# P6-02 — Hybrid mobile tables, cards and touch targets

**Status:** Proposed

**Outcome:** Travelers can read and edit trip details accurately on a phone.

## Scope

- Review itinerary, members, expenses, hotels, transit, rented vehicles and custom-section tables with narrow viewports and long text or extra custom columns.
- On phones, present itinerary, expenses, hotels, transit, rented vehicles and members as cards. Show all details vertically without collapse for hotels, transit, rented vehicles and members, including custom columns. Itinerary and expense cards show identifying information immediately and use expandable details for remaining fields. Group expenses by date, with undated entries grouped separately; show the date once per group on phones, and make receipt access available without expanding the card. Retain the fund and total. Preserve itinerary day and time-of-day grouping.
- On phones, retain horizontally scrollable tables for custom sections. Contain scrolling within the table workspace, provide a visible swipe cue, keep the item name identifiable while scrolling, and make the first and last columns and actions reachable by touch.
- Retain the existing table layout on desktop. Cards and tables must represent the same rows, ordering, values and custom fields; expanding details must not change trip data. Authorized users must be able to reach the existing edit and delete actions, including confirmations; viewers must not receive edit actions.
- Enlarge small workspace edit/delete, fund, navigation and other frequently used controls; aim for at least 44 × 44 CSS pixels where practical without overlapping adjacent targets. Keep visible icons proportionate and maintain accessible labels and focus styles.
- Preserve row identity, selection, existing edit/delete confirmation behavior and viewer restrictions.

## Acceptance criteria

1. On phones, hotel, transit, rented-vehicle and member cards display all fields vertically without expanding. Itinerary and expense cards expose remaining fields through accessible expandable details. Expenses are grouped by date, undated entries have their own group, date is not repeated inside mobile cards, and receipt access is outside the disclosure. All card views include custom fields; fund and total values remain correct. Itinerary cards retain day and time-of-day grouping.
2. Phone custom-section tables show a scrolling cue; users can identify the row and reach the first and last columns and actions by touch without unintended page-level horizontal scrolling.
3. Card and table views preserve the same data, ordering, custom fields and permitted edit/delete behavior, including confirmations. A viewer cannot access editing actions.
4. Frequently used icon controls have accessible names and measured target dimensions recorded; any target below the 44 × 44 goal has a documented reason and usable spacing. Expansion controls are keyboard accessible and report their state.
5. A desktop-width regression check confirms the existing table layout and behavior remain available.

## Dependencies and evidence

The user-reported pre-fix measurements were approximately 29 × 31 and 27 × 27 CSS pixels for itinerary actions. A CSS follow-up was made, but its rendered sizes and touch scrolling remain unverified. Measure actual rendered targets and test scrolling after the change. Refer to P5-03 R-02 and R-10.
