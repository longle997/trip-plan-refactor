# P2-02 — Implement the itinerary grid

**Phase:** Front-end Implementation  
**Business outcome:** Travelers can organize activities in a flexible day-by-day table.

## Requirements

- Provide single-day navigation and a **Tất cả ngày** view. In the all-days view, group activities under day ordinal/date headings; avoid repeating the date in each activity row. Provide **Thêm ngày** and day settings to add days, edit dates, or remove days and their activities.
- Offer **Theo buổi** and **Theo giờ** in the itinerary toolbar. The day-part view uses **Sáng**, **Chiều**, and **Tối** with a separate start-time field. The hourly view uses start time as the schedule column and shows untimed activities with a clear missing-time label.
- Show the same activities in both schedule views. Update the trip header and selected control when the view changes.
- Provide Activity, Location, Start time, and Notes as default fields. Use **Thêm hoạt động** as the main row-creation action and provide row removal.
- Support text, time, selection, and location custom column types. Provide **Thêm cột**, **Xóa cột**, and the custom column header shortcut. Ask which custom column to remove and explain that its row values will also be removed.
- Open an activity's validated Google Maps link or generated location search in a new tab. Keep wide tables horizontally scrollable; day context comes from navigation and group headings.

## Acceptance criteria

- Switching schedule views preserves all activities, including untimed ones, and retains any custom columns and row removals. Hourly mode creates rows only when an editor adds them.
- Travelers can edit itinerary values without leaving the trip view. A missing date or activity time can be added later.
- Custom columns remain usable when the grid is wider than the viewport. Canceling removal preserves the column, and confirming removes it and its values from that section.
- Validation, loading, and save failures remain visible without discarding the current edit.

## Current controls

- Editors can add, rename, reposition, and remove custom columns, and edit selection choices. Removal warns that column values will also be removed.
- The selected-day control, morning/afternoon/evening group icons, and icon-based action buttons are part of the current implementation.
