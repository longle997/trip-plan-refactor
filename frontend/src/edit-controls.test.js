import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('editors see an explicit edit control for activities and hotels; viewers do not', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Itinerary } = await server.ssrLoadModule('/src/Itinerary.jsx')
    const { default: Sections } = await server.ssrLoadModule('/src/Sections.jsx')
    const trip = { mode: 'parts', days: [{ id: 'd', date: '', activities: [{ id: 'a', name: 'Museum' }] }], columns: {}, hotels: [{ id: 'h', name: 'Hotel', location: 'Kyoto', photos: [] }], votes: {} }
    const props = { trip, busy: false, save() {}, modal: {}, user: { id: 'u' } }
    for (const [Component, extra, label] of [[Itinerary, {}, 'Sửa hoạt động Museum'], [Sections, { sectionId: 'hotel' }, 'Sửa khách sạn Hotel']]) {
      const render = editable => renderToStaticMarkup(React.createElement(Component, { ...props, ...extra, editable }))
      assert.match(render(true), new RegExp(`aria-label="${label}"[^>]*><svg[^>]*aria-hidden="true"[^>]*>.*?</svg></button>`))
      assert.doesNotMatch(render(false), new RegExp(`aria-label="${label}"`))
    }
  } finally { await server.close() }
})

test('hotel location links to Google Maps in both editor and viewer modes', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Sections } = await server.ssrLoadModule('/src/Sections.jsx')
    const trip = { hotels: [{ id: 'h', name: 'Hotel', location: 'Kyoto Station', photos: [] }], votes: {} }
    for (const editable of [true, false]) {
      const html = renderToStaticMarkup(React.createElement(Sections, { trip, sectionId: 'hotel', editable, busy: false, user: null, modal: {}, save() {} }))
      assert.match(html, /href="https:\/\/maps\.google\.com\/\?q=Kyoto%20Station"/)
    }
  } finally { await server.close() }
})
