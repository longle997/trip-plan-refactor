# Phase 1 — UI Design

## Business outcome

Travelers can understand how to create a trip, build an itinerary, manage trip sections, and collaborate from a coherent design that feels like a focused travel notebook.

## Business requirements

- Design the public entry and trip creation experiences, including schedule selection and optional start date.
- Design the whole-trip itinerary grid with day/date groups, schedule blocks, editable fields, and horizontal access to custom fields.
- Design section navigation, blank and preset sections, and the People and Expenses tables.
- Design view-only share-link copy and rotation states, and separate owner-managed editor access.
- Show loading, empty, validation, error, and small-screen states needed to complete the same core tasks.
- Follow the implemented travel-notebook direction: evergreen accents, paper-like surfaces, warm clay accents, bold readable sans-serif headings, compact table controls, and a mountain panorama behind the trip header.

## Phase completion criteria

- Desktop and phone layouts cover the core traveler journeys and are reviewed for consistency with the product goals and anti-goals.
- Design handoff defines screen behavior and states sufficiently for the front-end phase to implement without inventing core product behavior.
- Open policy questions recorded in the requirements index are resolved or explicitly handed to the product owner.

## Tickets

- [P1-01 — Establish the visual system and layout rules](P1-01-visual-system.md)
- [P1-02 — Design trip creation and itinerary journeys](P1-02-trip-and-itinerary-design.md)
- [P1-03 — Design sections, sharing, and responsive states](P1-03-sections-sharing-responsive.md)

## Current implementation reference

The current React application under [`frontend/src`](../../../../frontend/src) is the reference for the evolved UI. The earlier mockup is historical and does not include later features such as the mountain header, fund, or Excel import. This document describes implementation as of 2026-12-05; it does not assert that cross-device backend behavior has been delivered.
