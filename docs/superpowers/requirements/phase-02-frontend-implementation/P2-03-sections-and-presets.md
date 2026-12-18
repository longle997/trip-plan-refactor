# P2-03 — Implement trip sections and presets

**Phase:** Front-end Implementation  
**Business outcome:** A group can keep contacts, expenses, lodging choices, and transport plans alongside the itinerary.

## Requirements

- Show synchronized desktop sidebar navigation and section tabs. Use one main content area for **Lịch trình**, **Thành viên**, **Chi phí**, **Khách sạn**, **Di chuyển**, and any custom sections. **Thêm mục** offers the available built-in sections and a blank editable table.
- **Thành viên:** Use Name and Phone number as the two default columns. Allow adding and removing roster entries and managing custom columns. Keep roster entries separate from editor identities.
- **Chi phí:** Record description, whole-VND amount, free-form payer name, optional date, optional notes, and an optional bill image. Allow attaching a bill during creation and uploading, viewing, or replacing it afterward. Format amounts and the single total in Vietnamese đồng, such as **150.000 ₫**.
- **Khách sạn:** Show options in a table with name, location, optional phone number, custom columns, and multiple photos. Allow adding options and adding photos to an existing option. Each voter can cast one vote, move it to another option, or clear it. Show vote counts and highlight the highest positive count. Highlight all tied leaders and distinguish the tie in the label.
- **Di chuyển:** Use a table for **Máy bay** and **Ô tô** entries with an optional name, start time, optional arrival time, pickup location, optional date, and contact phone number. Include a **Xe thuê** subtab for rental business name, phone, location, pickup date, and return date. Location cells offer Google Maps searches.
- Reuse editable tables and common custom column controls for People, Expenses, Hotels, Transit, rented vehicles, and blank sections.
- **Quỹ chuyến đi:** Editors can initialize a nonnegative fund, add positive amounts, and correct the initial amount or an individual addition. New additions default to today's local date, which can be changed; existing undated additions stay undated until edited. Show the initial amount, dated additions, spending, and current balance. Deduct every expense, including existing expenses; the balance may be negative and recalculates when expenses change. Format numeric inputs with comma grouping.

## Acceptance criteria

- Switching sections preserves the current trip contents and updates the active navigation state. Built-in columns stay in place when a custom column is removed.
- Adding or removing an expense updates the VND total. A bill remains associated with its expense, and a failed replacement leaves the existing image available.
- Adding, changing, or clearing a hotel vote updates the tally and leader highlight. With zero votes, no hotel is highlighted. Hotel removal names the selected option and requires confirmation. Confirming also removes its photos and votes and recalculates the lead.
- Transit entries work with and without an optional date or phone number. Removing one entry preserves the others, including entries that share the same pickup location.

## Current behavior and integration limits

- Editors can reorder/remove sections and rename custom sections. Removing a standard section clears its rows; removing Expenses leaves the fund in place, and restoring Expenses makes it visible again.
- Hotel image preview supports previous/next navigation. Voting is tied to the signed-in user in the frontend; shared vote persistence and authoritative voter identification depend on the integrated trip service.
- Fund data uses the existing trip save flow. Its backend contract and cross-device behavior are not verified.
