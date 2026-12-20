# Baseline result — 20 December 2026, 19:11 ICT

[GitHub process report](https://github.com/longle997/trip-plan-refactor/issues/11#issuecomment-7886454207). Exact PR #20 head ac5487c32fe82fc62e82d2c1e328b5f513de848f, tree f2e2abe474b0a94e87bcbb3d44cbc359480e452a. No product code changes on the baseline, no push for #11, no merge/deployment.

- Frontend: 47 passed, 0 skipped; build exit 0.
- Backend: 86 passed in 79.341 seconds, zero skipped. Real local auth restart test included.
- Integrated: all 16 profile runs passed on English desktop (1280×720) and Vietnamese mobile emulation (390×844), two profiles for each group: auth/recovery, collaboration, itinerary/settings, navigation/members, trip sections, expenses/fund/settlement, polls, eight-tab Excel and protected attachments. Fixture per group was synthetic and four-day.
- Verified samples against six original Figma states at both sizes. Private report includes the side-by-side evidence. The mobile itinerary settings occupy more vertical space; mobile roster moves Add member into the content panel and uses different card actions. Not 100% pixel or behavior parity.
- The served app used real disposable PostgreSQL 17 and local Supabase Auth/GoTrue, with local captured email. No production configuration, live Google Maps, physical devices, hosted email, or hosted proxy body caps tested.

Keep #11 in progress. Use the source gaps and order in plan.md before repeating broad verification. Next run scheduled for 21:00 ICT. For repeatability, `qa/run-issue11-auth.sh` and `qa/run-issue11-collaboration.sh` are the local harness wrappers, and `qa/issue11-auth-evidence` holds the private captures. Never publish unreviewed logs or private Figma assets.
