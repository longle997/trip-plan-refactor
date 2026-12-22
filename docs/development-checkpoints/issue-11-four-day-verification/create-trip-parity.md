# Issue #11 checkpoint: Create trip
Date: 2026-12-22, 9 a.m. Vietnam run. Verified main base `c2b49a0e`. Local product `424b138ef1d76f934c5848f5408aaad2a3184940`, tree `bdfef99eb21ec9a0b8dece76239baf76e916cc0c`.

- D22/M22: the original grouped or hourly choice is back. The start date is optional and the end date appears after choosing a start. No date creates one undated day; start-only creates one dated day. The existing inclusive date range remains available. Existing callers still default to grouped. Dates and chosen mode persist without fabricating a date.
- Migration 17 permits an undated creation range and keeps the existing range bounds. It rejects a partial date pair and refuses rollback while saved undated trips exist. No live migration or push.
- Frontend: 50 passed, zero skips, production build passed. Tracked Playwright runs passed at 1280×720 and 390×844 using disposable PostgreSQL and Auth. Both ran trip creation with no date, one date and a four-day range, checked stored values and calendar mode after reloading, and recorded no page errors or horizontal overflow.
- D22 and M22 from the real form were compared with Figma. Hierarchy, choice layout and initial date field are comparable. The native date presentation and keyboard focus indicator remain visible, and the synthetic dashboard copy and position still differ slightly. These two views do not establish app-wide parity.
- Next: Add Day and focused rename; day batch settings, activity day selection and remaining parity gaps. Dashboard cards still display the trip's initial date, so the day settings follow-up should verify that a subsequently dated trip also shows the correct date in the list. Final 106-state comparison and complete four-day integration remain open.

Backend: 97 passed, one Auth-dependent restart test skipped in the general suite and passed separately with verified disposable Auth. Nothing was pushed or deployed.
