# P4-02 — Support trip and section editing

**Phase:** Backend Implementation  
**Business outcome:** Authorized editors can save and retrieve the full shared trip without losing other content.

## Requirements

- Support the frontend's trip shape and preserve stable IDs and order for days, activities, sections, custom columns/choices and values, people, expenses, hotels, votes, transit, rental vehicles, cover and fund.
- Persist VND expenses and receipts, hotel photos, authenticated per-user hotel votes, Maps locations, transit arrival times and rental details as described by Phase 2 and Phase 3.
- Preserve the fund and additions while allowing authorized corrections to their amounts; derive a possibly negative current balance using all current expenses. Safely represent aggregate numbers that exceed JavaScript's safe integer range.
- Apply confirmed Excel replacements and all other multi-record changes atomically. Preserve identity, access, custom sections, cover and fund as specified by Phase 3.
- Authenticate and authorize every mutation, enforce same-trip relationships and validate input server-side. `If-Match`/revision checks must reject stale writes without partial updates or silent data loss.
- Protect private image upload, retrieval, replacement and deletion. Coordinate database records and object storage through durable cleanup/retry; do not claim a database transaction covers external object deletion.

## Acceptance criteria

- A saved supported trip round-trips across separate sessions without data loss or cross-trip access.
- Expense create/edit/delete and imports yield the correct fund balance, including negative values, and do not change the original fund amount.
- Stale or unauthorized writes fail without applying a partial update; one editor cannot forge another user's hotel vote.
- Trip and section removals preserve or remove related content according to the Phase 3 model, including safe attachment lifecycle.
