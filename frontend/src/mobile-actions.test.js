import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('secondary controls are in the mobile more menu and primary itinerary actions remain', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Itinerary } = await server.ssrLoadModule('/src/Itinerary.jsx')
    const trip = { mode: 'parts', columns: {}, days: [{ id: 'd', date: '', activities: [] }] }
    const html = renderToStaticMarkup(React.createElement(Itinerary, { trip, editable: true, busy: false, modal: {} }))
    const menu = html.match(/<details class="column-actions">[\s\S]*?<\/details>/)?.[0] || ''
    assert.match(menu, /aria-label="Tùy chọn khác"/)
    assert.match(menu, /Thêm cột/)
    assert.match(menu, /Xóa cột/)
    assert.match(menu, /Cài đặt ngày/)
    assert.match(html, /Thêm ngày/)
    assert.match(html, /Thêm hoạt động/)
    assert.match(html, /Ngày trước/)
    const viewer = renderToStaticMarkup(React.createElement(Itinerary, { trip, editable: false, busy: false, modal: {} }))
    assert.doesNotMatch(viewer, /Tùy chọn khác/)
  } finally { await server.close() }
})

test('other trip sections offer a mobile row action menu only to editors', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Sections } = await server.ssrLoadModule('/src/Sections.jsx')
    const trip = { columns: {}, people: [{ id: 'p', name: 'An' }], expenses: [{ id: 'e', name: 'Ăn sáng', amount: 1 }], hotels: [{ id: 'h', name: 'Hotel', photos: [] }], votes: {}, transit: [{ id: 't', name: 'Bus', mode: 'Car' }], customSections: [{ id: 'custom', name: 'Khác', rows: [{ id: 'c', name: 'Mục' }] }] }
    for (const [sectionId, name] of [['people', 'An'], ['expenses', 'Ăn sáng'], ['hotel', 'Hotel'], ['transit', 'Bus'], ['custom', 'Mục']]) {
      const props = { trip, sectionId, busy: false, modal: {}, save() {}, user: { id: 'u' } }
      const editor = renderToStaticMarkup(React.createElement(Sections, { ...props, editable: true }))
      const viewer = renderToStaticMarkup(React.createElement(Sections, { ...props, editable: false }))
      assert.match(editor, new RegExp(`aria-label="Tùy chọn ${name}"`))
      assert.match(editor, /class="activity-actions-menu section-more-menu"/)
      assert.doesNotMatch(viewer, /class="activity-actions-more"/)
      const busy = renderToStaticMarkup(React.createElement(Sections, { ...props, editable: true, busy: true }))
      const menu = busy.match(/<div class="activity-actions-menu section-more-menu">[\s\S]*?<\/div>/)?.[0] || ''
      assert.match(menu, /disabled=""[^>]*>(?:(?!<\/button>)[\s\S])*Sửa/)
      assert.match(menu, /disabled=""[^>]*>(?:(?!<\/button>)[\s\S])*Xóa/)
    }
  } finally { await server.close() }
})
