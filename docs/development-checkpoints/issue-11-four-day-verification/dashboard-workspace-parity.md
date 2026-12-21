# Issue #11: landing, dashboard, itinerary controls, and confirmation states

Status: **draft candidate, not visual sign-off**. Original Figma remains the reference; no change to the original repository or live trips. The earlier audit found 102 real pairs and four missing state captures. The four original IDs remain part of the required final 106; do not close #11 based on individual snippets.

| References | What changed | Intentional differences or remaining work |
| --- | --- | --- |
| D01/M01, D02/M02 | Editorial landing, quick-access panel, authenticated welcome band, cover cards and real owner/editor badges. Shared-link input opens only canonical links on the same deployment. | Keep a compact language selector. Create on the public page opens sign-in; do not pretend anonymous edits persist. Old deployment links are not translated to the rewrite. Sample text, branding details and greeting differ. |
| D22/M22 and M25–M29, M35, M39–M43, M51 | Selected centered editors now dock on mobile using the existing shared dialog. Includes trip creation/settings, day settings, column management and the workspace dialogs used by members, sections and entries. | Existing date and validation requirements, single-day edit, ordered column edits and section permissions remain. Compare form-specific labels, fields, and content/scroll at each reference. |
| D03/M03, D04/M04 | Explicit safe Google Maps links and keyboard-accessible Notes disclosures; time and activity title share a row on mobile; desktop has visible column dividers. | Activity editing is still behind the editor control and retains explicit deletion confirmation. The secondary itinerary toolbar still needs parity work. |
| D30/M30, D45/M45, D46/M46, D47/M47, D48/M48 | Share sheet on mobile, centered on desktop. First and subsequent link creation require explicit confirmation, with a warning that a prior link may exist even if not displayed. Cancel never issues a link. | Keep disclosure of actual read-only access and separate editor access. Do not publish a live token in evidence. |
| D34/M34 | Owner-only trip deletion has a distinct confirmation, Cancel-first keyboard focus, a required explicit confirm value and a revision check. The database removes only rows related to that trip. | Reached via Trip Settings. Neither opening/cancelling nor losing the owner role deletes the trip. |

## Verification and limits

- Red checks showed the old dashboard still had the signed-out heading, Maps lacked a dedicated action, first share click immediately issued the link, and the trip deletion endpoint returned 405.
- Latest automated checks: **48 frontend tests passed** and the production build succeeded. Four targeted PostgreSQL tests passed (role listing, permissions and deletion cascade, creation, edit and reopen). This is not the full backend suite.
- Owner deletion passed on 1280×720 and 390×844 Chromium with disposable Auth/PostgreSQL; cancellation preserved the trip and confirmed deletion returned to the dashboard. PostgreSQL separately denied editor, viewer, other user, stale-revision and unconfirmed requests and retained a second trip.
- The real desktop dashboard/link flow passed. On mobile, screenshots and viewer access were reached before a later dashboard reload encountered a disposable Auth 503. Do not treat that run as a complete mobile pass; rerun on an idle local stack. The narrow English profile still needs a clean run.
- Use the browser scripts under `tests/e2e/dashboard/` and `tests/e2e/itinerary-controls/` with disposable local services. A final visual report must use screenshots of all 106 on one exact candidate and separate actual matched views from workflow counterparts/open differences. No merge, deployment or issue closure.
