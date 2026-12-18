# P5-05 — Verify private storage and data integrity

**Phase:** Integration Test
**Sources:** P2-03, P2-04, P4-01–P4-04
**Outcome:** Trips round-trip without unauthorized access, data loss, unsafe images or inconsistent cleanup.

| ID | Scenario / action | Expected result |
|---|---|---|
| D-01 | Create and reload a representative trip with multiple days, activities, custom sections/columns, roster, expenses, hotels/photos/votes, transit/rentals, cover and fund. | IDs, order, dates, values, relationships and access survive a separate authenticated session. |
| D-02 | Use malformed IDs, invalid dates/times/URLs, invalid VND values, oversized amounts and cross-trip asset/row references. | Server validation rejects the request and transaction leaves the entire previous trip intact. |
| D-03 | Test zero initial fund, positive top-ups, invalid negative/zero/fractional/unsafe amounts, negative balance and large aggregate totals. | Valid amounts round-trip, invalid writes fail atomically, and totals remain exact without unsafe-number conversion. |
| D-04 | Correct an initial amount and one of several dated top-ups; test an existing undated top-up and an older client omitting date. | Corrected amount/date persist, unrelated entries and omitted existing dates remain unchanged; no historical date is invented. |
| D-05 | Upload valid supported images at allowed size for covers, receipts and hotel photos; attempt unsupported, corrupt, oversized or mismatched images. | Valid uploads complete and render; invalid uploads are rejected without replacing the existing attachment. |
| D-06 | Access a private asset as owner, editor, current viewer, unrelated user, revoked editor and holder of a rotated link. | Only currently authorized access succeeds; object keys and durable public URLs are not exposed. |
| D-07 | Remove/replace an image, hotel, expense, section or trip; process cleanup queue and simulate temporary Storage deletion failure. | Database associations are correct; cleanup is durable and retryable; unrelated assets remain accessible. |
| D-08 | Abandon an initialized or uploaded but unattached asset; exercise cleanup and documented reconciliation. | Expired/unattached items are eventually cleaned or explicitly reported for reconciliation; live attached assets are never deleted. |
| D-09 | Test Excel replacement failure during validation and stale revision, then successful replacement. | Failed operations leave old data intact; successful replacement follows the preserved/cleared scope in P2-04. |
| D-10 | Check all migrations in order on a new disposable database and apply only pending migrations on a representative existing test database containing trips and funds. | No reset or user-data loss; older contributions have null dates; the backend works after all required migrations are applied. |
| D-11 | Delete a trip as owner with current revision; try stale revision and non-owner. | Only authorized current deletion succeeds; related database records are removed and object cleanup is queued. |
| D-12 | Simulate service failure or process interruption around upload and metadata/cleanup operations. | Failure is surfaced; retries do not delete live data. Record orphan-reconciliation limitations and unresolved cases. |
| D-13 | Save and reload transport entries with named and unnamed rows, then submit an unrelated edit from an older client that omits the name field. | Names round-trip, pre-existing unnamed rows remain valid, and the older client's omission does not erase a saved name. |
| D-14 | Apply the transit-name migration to a disposable database containing transport entries; test valid names, an empty name and a value over 120 characters. | Existing rows remain intact and unnamed; valid changes persist, and an excessive name is rejected without partial trip changes. |

**Acceptance:** Record database, API and Storage evidence separately. A SQL transaction alone does not prove external object deletion; test with a real isolated Storage service and cleanup worker.
