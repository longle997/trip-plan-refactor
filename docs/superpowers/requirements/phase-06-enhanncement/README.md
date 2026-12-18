# Phase 6 — Mobile experience enhancements

## Outcome

Make TripPlan's existing frontend comfortable to use on phones while preserving desktop behavior, trip data and access controls. These are proposed tasks, not a claim that mobile support is complete.

## Current evidence

A user-provided Chrome report at **390 × 844 CSS pixels** found that the home page reflows without page-wide horizontal overflow, an existing trip opens, and navigation from itinerary to members works. It also found small itinerary action targets. A subsequent CSS change targets larger controls, but its rendered sizes and touch scrolling have not been independently verified. Full create, edit, share and delete journeys on a physical phone remain untested. See the [mobile task record](../../../../.sdlc/changes/mobile-responsive/04-implementation.md) and [P5-03 responsive test inventory](../phase-05-integration-test/P5-03-responsive-and-recovery.md).

## Design decision

**Selected:** use a hybrid phone layout. Show hotels, transit, rented vehicles and members as cards with all details visible vertically; itinerary and expense cards use expandable details. Retain horizontally scrollable tables for custom sections and desktop tables for all sections. Both layouts must expose the same data, custom fields, permitted actions and ordering; see P6-02 for the detailed requirements. This is a design decision, not a claim that implementation or mobile verification is complete.

## Tasks and order

1. [P6-01 — Mobile navigation and layout](P6-01-mobile-navigation.md)
2. [P6-02 — Tables and touch targets](P6-02-mobile-tables.md)
3. [P6-03 — Dialogs, forms and media](P6-03-mobile-dialogs-and-media.md)
4. [P6-04 — Mobile verification and release evidence](P6-04-mobile-verification.md)

Tasks may be assessed independently, but verification must cover the integrated experience. Use demo or disposable fixtures, preserve current uncommitted work and avoid modifying real trips or production data during testing.
