# #7: Lodging, transport, favorites and custom sections

Base: verified main at 2b90a759. Scope: restore original behavior and visual structure, not a redesign.

- Match the approved original reference: desktop section panels and tables (D08–D12, D14), mobile cards and segmented section views (M08–M12), contained mobile custom table (M14), and associated entry dialogs. Keep existing cover and workspace shell. Do not show dead controls.
- Add revision-checked persisted rows with stable IDs and explicit deletion. Restore directions, search, rides and rentals, Check-in and Food, and custom section title and columns, and extra columns on lodging/rides/rentals. Keep phones private from link viewers, preserve preferences and data across reload, and use typed built-in fields rather than free-form serialized form state.
- Keep photos/receipts in #10 and the active general poll in #9. Do not reintroduce legacy hotel voting.
- Verify actual flows at desktop and mobile with a synthetic four-day trip. Check editable/read-only permissions, wrong/stale inputs, mobile horizontal overflow and touch, and compare screenshots against the corresponding design frames before delivering a report.
