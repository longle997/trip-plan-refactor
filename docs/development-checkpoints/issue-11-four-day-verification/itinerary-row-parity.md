# Itinerary row parity checkpoint

Verified grouped and chronological four-day itinerary states against D03/D04 and M03/M04. Standard desktop rows now have adjacent edit/delete controls, compact headings and Map/Notes, and clearer morning/afternoon/evening icons. Standard mobile rows open a 44px actions disclosure. Delete opens an explicit confirmation, defaults focus to Cancel, and uses the existing revision-checked delete path. No changes to viewer permissions or backend rules.

- The preceding build failed the browser regression because the desktop Delete action did not exist. Both desktop (1280×720) and mobile (390×844) passed on disposable Auth/PostgreSQL after the changes. Tests checked keyboard edit and confirmation, focus return, no writes on Cancel, removal of only the selected activity, and no page-width overflow.
- 48 frontend tests passed, zero skipped; production build passed. The four grouped/chronological screenshots were inspected. Longer place names can wrap the map button on desktop; source data, sidebar details and custom columns still vary. This comparison is not the 106-reference release audit.
