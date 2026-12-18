# P2-04 — Implement sharing, feedback, and responsive behavior

**Phase:** Front-end Implementation  
**Business outcome:** Travelers can manage shared access and use the planner across common screen sizes.

## Requirements

- Open the same view-link dialog from **Chia sẻ chuyến đi** and **Quản lý liên kết**. Display the current link and make **Sao chép liên kết** the primary action.
- Explain in Vietnamese that anyone holding the link can view the trip. The owner can separately grant or remove editing access for signed-in members.
- Ask for confirmation before replacing the view link. Explain that the current link will stop working. After a successful rotation, show the replacement link and copy feedback.
- Provide empty, loading, validation, saving, error, and invalid or unavailable link states. Use browser-local recent links and display preferences only for convenience.
- Keep the desktop sidebar and trip tabs synchronized. On phones, use the compact header and wrapping section tabs from the mockup. Keep itinerary, people, expense, transit, and custom tables horizontally scrollable. Keep the hotel table horizontally scrollable.
- Make core controls keyboard-operable with visible focus. Move focus into an opened dialog, keep it inside while the dialog is open, support Escape, and return focus to the opening control or an appropriate surviving control.

## Acceptance criteria

- Canceling link rotation preserves the current URL. Rotation invalidates the previous view key in the demo; cross-browser or cross-device access requires an integrated trip service.
- A failed save or link operation gives actionable feedback in Vietnamese and preserves the applicable current state.
- On phones, the main trip sections remain reachable, tables scroll within the workspace, and dialogs fit and scroll when necessary.
- Keyboard users can switch schedule views, open and close dialogs, and complete core actions with focus remaining visible.

## Excel import

- Editors can download a browser-generated `.xlsx` template with sheets for itinerary, members, expenses, hotels, transit, and rented vehicles. Uploads are parsed and validated in the browser; the file must be at most 5 MB and use the complete template.
- A preview shows row counts, validation errors, and an explicit replacement confirmation. Import replaces the standard sections, including empty sheets, old row attachments, hotel votes, and custom-column values for replaced rows. Trip identity, sharing, custom sections, and the fund are retained; the fund balance is recalculated. A stale trip revision blocks the import.
- The size check limits compressed file size; decompressed workbook memory is not separately bounded. Upload/import persists through the existing trip save flow; backend support is not verified.
