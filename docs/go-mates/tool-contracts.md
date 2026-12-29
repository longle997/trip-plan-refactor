# Go-Mates MCP tool and itinerary contracts

**Contract version:** `0.1.0`  
**Status:** Frozen for GM-03/GM-04 implementation. Not implemented.  
**Issue:** [#26](https://github.com/longle997/trip-plan-refactor/issues/26)  
**Machine schema:** [`schemas/v0.1.0.json`](schemas/v0.1.0.json)

This file is the source of truth for MCP tools and the itinerary commit unit. Implement the co-located MCP in this repository against it. The plugin package in [longle997/ai-plug-in](https://github.com/longle997/ai-plug-in) must **reference** this document (path + version). Do not fork a second contract there.

JSON uses **camelCase**, matching `frontend/src/shared/lib/contracts.ts` and FastAPI aliases. IDs that already exist in TripPlan are UUID strings. Catalog IDs are opaque strings issued by Go-Mates.

Examples are **synthetic**. They are not real places, trips, or users.

## 1. Versioning

- `contractVersion` is `MAJOR.MINOR.PATCH`. This document is `0.1.0`.
- Breaking field, tool, or error-code changes bump **MAJOR** (or MINOR while still `0.x`).
- Additive optional fields bump MINOR. Typo/doc-only PATCH.
- Every tool result includes `contractVersion`. Clients that do not recognize the major version must stop rather than guess.
- MCP protocol / OAuth / `wwwAuthenticate` challenges are **outside** this contract. Do not overload application `code` for those.

## 2. Envelope

Success:

```json
{
  "status": "ok",
  "contractVersion": "0.1.0"
}
```

Application error (tool result, not a protocol exception):

```json
{
  "status": "error",
  "contractVersion": "0.1.0",
  "code": "STALE_DRAFT",
  "detail": "Revision 1 is no longer the current draft."
}
```

| Field | Rule |
|---|---|
| `status` | `ok` or `error` |
| `contractVersion` | Required |
| `code` | Required on `error`. One of the codes in §6 |
| `detail` | Safe, short, no tokens, no raw itinerary dumps |
| Extra payload | Sibling fields documented per tool |

Do not put `userId`, access tokens, API keys, or `approved: true` from the model on any request.

## 3. What exists today vs this contract

Grounded in `backend/tripplan/models/itinerary.py` and maps services on `main` (`c957e1dd`).

| Shape | Today | MCP |
|---|---|---|
| `TripDraft` | `POST /api/trips`: title, optional dates, `itineraryMode`. Creates empty days, **no** activities | Reuse field limits. MCP `create_trip` is **not** this endpoint |
| `ActivityDraft` | Per-activity writes; `customValues` allowed | Reuse title/time/location/notes/pin/`dayPart`. **No** `customValues` in MVP |
| `ListedTrip` | id, title, dates, `access` owner\|editor | `get_my_trips` |
| `Trip` | Also members, finance, polls, columns, `sectionData`, `revision` | `get_trip_details` returns a **minimal** itinerary only |
| `/api/places` | Vietmap/Nominatim typeahead, max 5, min query length 4 | **Not** `search_locations`. Autocomplete may enrich a catalog miss; never labelled popular |
| `/api/journey` | `{ "km": number \| null }` from OSRM pins | `estimate_route` |
| Draft / approval / operation | **Missing** | New. Persistence is GM-08/GM-10 |
| `location_catalog` | **Missing** | New. GM-03 |
| OAuth MCP token | Browser `/user` + non-zero `session_id` | Different verifier (GM-05). Do not reuse `SupabaseIdentity` as-is |

Website revision conflicts stay HTTP 409 on existing REST. MCP uses `STALE_DRAFT` / `VALIDATION_ERROR` in the envelope.

## 4. Tool inventory (frozen names)

| Tool | Access | Side effect |
|---|---|---|
| `search_locations` | Public | Read |
| `get_location_details` | Public | Read |
| `estimate_route` | Public | Read |
| `get_profile` | OAuth | Read |
| `get_my_trips` | OAuth | Read |
| `get_trip_details` | OAuth + trip access | Read |
| `prepare_trip_draft` | OAuth | Write: upsert owner-scoped draft; **not** a trip |
| `get_draft_status` | OAuth + owner | Read |
| `create_trip` | OAuth + **website** approval of that revision | Write: atomic commit once |
| `get_operation_status` | OAuth + owner | Read |

Public tools work without a linked account. Protected tools must trigger host account-linking (MCP mixed auth), not a login sentence.

Forbidden on every tool: raw SQL, arbitrary URLs, `userId` / `ownerId` arguments, bearer tokens in arguments, a model-supplied approval flag, finance/polls/members/photos in the commit unit.

## 5. Shared types

### 5.1 Location (catalog)

| Field | Type | Notes |
|---|---|---|
| `id` | string, 1–80 | Stable Go-Mates catalog id. Not a Vietmap `ref` |
| `name` | string, 1–160 | Display name |
| `category` | `cafe` \| `food` \| `attraction` \| `lodging` \| `market` \| `nature` \| `other` | |
| `city` | string, 1–80 | Destination used for filtering |
| `lat` / `lng` | number or null | Both null or both present; WGS84 |
| `mapUrl` | string ≤500 or null | Consumer HTTPS Maps **search** link from validated coords, or null |
| `source` | object | See below |
| `estimatedPriceVnd` | integer ≥0 or null | Unknown = null. Never invent |
| `openingHours` | string ≤200 or null | Unknown = null |
| `tags` | string[] ≤16, each ≤40 | Preference tags |
| `popularityScore` | number or null | **Null unless** `popularityBasis` is set |
| `popularityBasis` | string ≤200 or null | Required to call a result popular |
| `active` | boolean | Inactive records are omitted from search |

`source`:

```json
{
  "kind": "curated",
  "provider": null,
  "providerId": null,
  "attribution": "Go-Mates editorial",
  "verifiedAt": "2026-12-01"
}
```

`kind`: `curated` \| `vietmap` \| `nominatim`. Nominatim has **no** stable `providerId`. Do not persist Google Places ids. Do not use Google Maps Platform.

### 5.2 Itinerary commit unit (`ItineraryDraft`)

Reuses TripPlan field limits. MCP-only tighter bounds are marked.

| Field | Rule |
|---|---|
| `title` | 1–120, no NUL |
| `startDate` / `endDate` | `YYYY-MM-DD` or omitted. End requires start. Inclusive span 1–**14** days on MCP (website allows 366) |
| `itineraryMode` | `grouped` (default) or `chronological` |
| `days` | 1–14 items. Each day has `date` (`YYYY-MM-DD` or `null`) and `activities` |
| `days[].activities` | 0–12 each; **total ≤80** |
| activity `title` | 1–160 |
| `time` | `""` or `HH:MM` 00:00–23:59 |
| `location` | ≤200, may be empty |
| `notes` | ≤2000 |
| `lat` / `lng` | optional pair, in range |
| `mapUrl` | ≤500, default `""` |
| `dayPart` | `morning` \| `afternoon` \| `evening` or omitted |
| `locationId` | optional catalog id; backend must resolve at commit |

Omit: `customValues`, members, finance, polls, photos, columns, `sectionData`, `timeZone` (optional later).

Days with `date: null` are allowed (undated trips). If any day has a date, every day in that draft must have a unique date inside the trip span.

### 5.3 Draft and operation (new)

These tables do not exist yet (GM-08 / GM-10). Contract only.

| Resource | Fields |
|---|---|
| Draft | `draftId` (server UUID), `revision` (int ≥1), `contentHash` (hex), `state`, `expiresAt` (ISO-8601), `approvalUrl` |
| Operation | `operationId` (server UUID, issued **before** first commit), `state`, `tripId` (when succeeded), `tripUrl` (when succeeded) |

Draft `state`: `draft` \| `awaiting_approval` \| `approved` \| `cancelled` \| `expired` \| `consumed`

Operation `state`: `pending` \| `succeeded` \| `retryable` \| `failed`

`approvalUrl` is owner-only after login: `{appOrigin}/ai/drafts/{draftId}/review`. The URL **identifies** a draft; it does not grant permission. App origin is the configured public origin (today `https://local-trip-planner.vercel.app`), never guessed from the model.

## 6. Error codes

| Code | When |
|---|---|
| `VALIDATION_ERROR` | Bounds, dates, pins, unknown catalog id, extra fields |
| `NOT_FOUND_OR_FORBIDDEN` | Missing or cross-user draft/trip. Same code; do not leak existence |
| `APPROVAL_REQUIRED` | `create_trip` without a current, unconsumed website approval for that revision |
| `STALE_DRAFT` | `revision` / `contentHash` is not the current draft |
| `OPERATION_PENDING` | Commit in progress; poll `get_operation_status` |
| `PROVIDER_UNAVAILABLE` | Catalog miss plus provider down; route/weather-style failure |

Website REST keeps 401/403/404/409/422/503. MCP application errors use this table even when HTTP is 200 on the tool result.

## 7. Tools

### 7.1 `search_locations` — public

Request:

```json
{
  "destination": "Da Lat",
  "query": "quiet cafe",
  "category": "cafe",
  "preferredTags": ["quiet", "scenic"],
  "limit": 5,
  "cursor": null
}
```

| Input | Rule |
|---|---|
| `destination` | Required, 1–80. City/province bias |
| `query` | Optional, 0–160. Empty = browse category in destination |
| `category` | Optional enum from §5.1 |
| `preferredTags` | Optional, ≤8 |
| `limit` | 1–20, default 5 |
| `cursor` | Opaque or null |

Response (`status: ok`):

```json
{
  "status": "ok",
  "contractVersion": "0.1.0",
  "locations": [
    {
      "id": "catalog-example-001",
      "name": "Example cafe",
      "category": "cafe",
      "city": "Da Lat",
      "lat": 11.9404,
      "lng": 108.4583,
      "mapUrl": "https://www.google.com/maps/search/?api=1&query=11.9404%2C108.4583",
      "source": {
        "kind": "curated",
        "provider": null,
        "providerId": null,
        "attribution": "Go-Mates editorial",
        "verifiedAt": null
      },
      "estimatedPriceVnd": null,
      "openingHours": null,
      "tags": ["quiet", "scenic"],
      "popularityScore": null,
      "popularityBasis": null,
      "active": true
    }
  ],
  "nextCursor": null
}
```

Empty list is `ok` with `locations: []`. Provider failure after a catalog miss may be `PROVIDER_UNAVAILABLE`. Never return private trips.

### 7.2 `get_location_details` — public

Request: `{ "id": "catalog-example-001" }`

`id` is a catalog id. Optional later: resolve Vietmap `ref` only if the catalog row stores it.

Response: envelope + one `location` object as in §5.1. Unknown id → `NOT_FOUND_OR_FORBIDDEN`.

### 7.3 `estimate_route` — public

Request:

```json
{
  "pins": ["11.9404,108.4583", "11.9430,108.4380"],
  "profile": "driving"
}
```

| Input | Rule |
|---|---|
| `pins` | 2–40 strings `lat,lng` (same order as `/api/journey`) |
| `profile` | `driving` (default) \| `bike` \| `foot` |

Response: `{ "status": "ok", "contractVersion": "0.1.0", "km": 3.2, "limitations": ["OSRM public graph; not live traffic"] }`

Fewer than two valid pins or provider failure: `km` null and `code` omitted (`ok`) **or** `PROVIDER_UNAVAILABLE` if the router is down. Do not geocode place names.

### 7.4 `get_profile` — OAuth

No arguments. Response:

```json
{
  "status": "ok",
  "contractVersion": "0.1.0",
  "displayName": "Example traveler"
}
```

No email, no user id, no tokens.

### 7.5 `get_my_trips` — OAuth

Request: `{ "limit": 20, "cursor": null }` (`limit` 1–50, default 20).

Response items match `ListedTrip` without implying editor-grant APIs:

```json
{
  "status": "ok",
  "contractVersion": "0.1.0",
  "trips": [
    {
      "id": "0476891a-4958-48e6-9a5f-50a02d69dd0c",
      "title": "Example Da Lat weekend",
      "startDate": "2026-04-10",
      "endDate": "2026-04-12",
      "access": "owner"
    }
  ],
  "nextCursor": null
}
```

`access` is `owner` or `editor` only (not viewer share links).

### 7.6 `get_trip_details` — OAuth + access

Request: `{ "tripId": "0476891a-4958-48e6-9a5f-50a02d69dd0c" }`

Response `trip`:

```json
{
  "id": "0476891a-4958-48e6-9a5f-50a02d69dd0c",
  "title": "Example Da Lat weekend",
  "startDate": "2026-04-10",
  "endDate": "2026-04-12",
  "itineraryMode": "grouped",
  "revision": 4,
  "access": "owner",
  "tripUrl": "https://local-trip-planner.vercel.app/trips/0476891a-4958-48e6-9a5f-50a02d69dd0c",
  "days": [
    {
      "id": "11111111-1111-4111-8111-111111111111",
      "date": "2026-04-10",
      "activities": [
        {
          "id": "22222222-2222-4222-8222-222222222222",
          "title": "Example cafe",
          "time": "09:00",
          "location": "Example cafe",
          "notes": "",
          "lat": 11.9404,
          "lng": 108.4583,
          "mapUrl": "https://www.google.com/maps/search/?api=1&query=11.9404%2C108.4583",
          "dayPart": "morning",
          "locationId": "catalog-example-001"
        }
      ]
    }
  ]
}
```

Omit members, finance, polls, columns, `sectionData`, attachments. Wrong user → `NOT_FOUND_OR_FORBIDDEN`. Viewer share keys are not a plugin tool.

`tripUrl` is always `{appOrigin}/trips/{uuid}` with no query string. Fragment `#key=` is website-only.

### 7.7 `prepare_trip_draft` — OAuth (new)

Request: `{ "itinerary": { ...ItineraryDraft } }` plus optional `{ "draftId": "<existing>" }` to revise.

Response:

```json
{
  "status": "ok",
  "contractVersion": "0.1.0",
  "draftId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  "revision": 1,
  "contentHash": "sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "operationId": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  "state": "awaiting_approval",
  "expiresAt": "2026-04-17T12:00:00+07:00",
  "approvalUrl": "https://local-trip-planner.vercel.app/ai/drafts/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/review",
  "warnings": []
}
```

Warnings are non-fatal (`unknown opening hours`, unresolved `locationId`, etc.). This call **must not** insert into `trips`. Revising bumps `revision` and invalidates prior approvals.

`operationId` is created here so a later `create_trip` never mints a new id to retry.

### 7.8 `get_draft_status` — OAuth + owner

Request: `{ "draftId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" }`

Response: draft fields in §5.3 plus `revision` and `contentHash`. Other users → `NOT_FOUND_OR_FORBIDDEN`.

### 7.9 `create_trip` — OAuth + website approval (new)

**Valid request:**

```json
{
  "draftId": "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  "revision": 2,
  "operationId": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
}
```

**Valid success:**

```json
{
  "status": "ok",
  "contractVersion": "0.1.0",
  "operationId": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  "operationState": "succeeded",
  "tripId": "0476891a-4958-48e6-9a5f-50a02d69dd0c",
  "tripUrl": "https://local-trip-planner.vercel.app/trips/0476891a-4958-48e6-9a5f-50a02d69dd0c"
}
```

The backend commits the **exact** approved revision (trip + days + activities) in one transaction, consumes the approval, and stores the receipt. Retry with the same `operationId` returns this receipt. A different payload with the same id is `VALIDATION_ERROR`.

This is **not** `POST /api/trips`.

**Stale-draft reject** (approved revision 1, current draft 2):

```json
{
  "status": "error",
  "contractVersion": "0.1.0",
  "code": "STALE_DRAFT",
  "detail": "Revision 1 is not the current draft."
}
```

No `approved` field is accepted. Missing website approval → `APPROVAL_REQUIRED`. In-flight commit → `OPERATION_PENDING`.

### 7.10 `get_operation_status` — OAuth + owner

Request: `{ "operationId": "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" }`

Response: `operationState`, and `tripId` / `tripUrl` when succeeded. Lost HTTP after commit is recovered here.

## 8. Canonical URLs

| Kind | Pattern |
|---|---|
| Trip | `{appOrigin}/trips/{uuid}` |
| Draft review | `{appOrigin}/ai/drafts/{draftId}/review` |
| Auth verify / recovery | `{appOrigin}/auth/verify`, `{appOrigin}/auth/recovery` (existing; not MCP) |
| Viewer share | `{appOrigin}/trips/{uuid}#key=…` — not a plugin write path |

`appOrigin` comes from backend config (`TRIPPLAN_FRONTEND_ORIGIN`), not from the model. Lower case, no trailing slash.

## 9. Implementation notes (out of scope here)

- GM-03: `location_catalog` + `search_locations` / details.
- GM-04: Streamable HTTP MCP in this repo; public tools only until GM-05.
- GM-05: OAuth spike; mixed-mode challenge.
- GM-08–10: draft, approval, atomic commit.
- `ai-plug-in`: skills after this contract; no copy of the schema unless a dated snapshot is required for a ZIP, and that snapshot must name `0.1.0` and this path.
