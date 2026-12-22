# Check-in photos and lodging row photo action

Issue #11, Dec 21, 5 p.m. Vietnam run. Product snapshot: `7f9e6f0d1017a8ee5fa6afb87c954ebf7e76b36b`, tree `a41f79edd3d80a9311ca6df7d14a5ced273cf221`. Local only, based on `c2b49a0e`. No push or deployment.

- **D42/M42:** Check-in authoring has the matching title, optional price/photo labels, and a working photo picker. Saved photos can be opened from the correct check-in card. They use the existing private attachment storage and access rules.
- **D08/M08:** Lodging has a dedicated desktop photo column and a mobile card footer below contact details. They show a no-photo state or photo count and let editors and owners add a file to an existing row. Adding a photo retains prior photos and does not overwrite lodging fields.
- Migration 15 keeps the existing composite trip/entry/type foreign key, constraints and cascade. It refuses rollback while check-in images exist, rather than deleting assets. The Excel workbook attachment allowlist is unchanged.

## Verification

- Local desktop 1280×720 and mobile 390×844 Playwright passed with synthetic four-day trips, disposable PostgreSQL and Auth: upload and protected render for lodging, check-in, and menu; second photo appended to an existing lodging row; row fields preserved; photo button regained focus; mobile footer below phone; no page-wide overflow in those journeys.
- Frontend: 49 unit tests passed, zero skipped. Production build passed with existing dependency and chunk-size warnings.
- Backend: 90 passed and one verified-Auth restart test skipped in the broad invocation. That restart test passed separately with a disposable verified account after a concurrent attempt timed out. Coverage includes invalid-image atomic rejection, unsigned access denied, through-link read-only access, row deletion cascade, and downgrade refusal with saved check-in photos.
- Re-captured and viewed D08/M08/D42/M42 against the original, 4/4 and zero recorded page errors. The desktop lodging audit shot was taken before the attachment list loaded; the separate browser screenshot verifies the loaded no-photo state. The mobile check-in sheet starts about 13 px lower than the reference.
- This slice does not sign off full visual parity. The comparison still has spacing, focus treatment, content fixture and workspace-header UI differences. The whole-app four-day integration gate and final 106-reference rerun remain open.
