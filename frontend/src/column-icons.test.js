import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('built-in table headings have decorative icons and preserve their names', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Itinerary } = await server.ssrLoadModule('/src/Itinerary.jsx')
    const { default: Sections } = await server.ssrLoadModule('/src/Sections.jsx')
    const trip = { mode: 'parts', days: [{ id: 'd', activities: [] }], columns: {}, people: [], hotels: [{ id: 'h', name: 'Hotel', photos: [] }], votes: {} }
    for (const [Component, extra, heading] of [[Itinerary, {}, 'Hoạt động'], [Sections, { sectionId: 'people' }, 'Tên'], [Sections, { sectionId: 'hotel' }, 'Khách sạn']]) {
      const html = renderToStaticMarkup(React.createElement(Component, { trip, editable: true, busy: false, modal: {}, save() {}, ...extra }))
      assert.match(html, new RegExp(`<th[^>]*><span class="column-label"><svg[^>]*aria-hidden="true"[^>]*>.*?</svg>${heading}</span></th>`))
    }
  } finally { await server.close() }
})
