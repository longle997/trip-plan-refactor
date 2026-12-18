import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('mobile member details include custom data without exposing viewer edit actions', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Sections } = await server.ssrLoadModule('/src/Sections.jsx')
    const trip = { people: [{ id: 'p', name: 'An', phone: '123', values: { c: 'Vegetarian' } }], columns: { people: [{ id: 'c', name: 'Food' }] } }
    const html = renderToStaticMarkup(React.createElement(Sections, { trip, sectionId: 'people', editable: false, busy: false, modal: {} }))
    assert.match(html, /class="mobile-card-details"/)
    assert.match(html.match(/<div class="mobile-card-details">[\s\S]*?<\/dl><\/div>/)[0], /Vegetarian/)
    assert.doesNotMatch(html, /<summary>Xem chi tiết<\/summary>/)
    assert.doesNotMatch(html, /aria-label="Sửa An"/)
  } finally { await server.close() }
})

test('itinerary and hotel details retain custom values and viewer restrictions', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Itinerary } = await server.ssrLoadModule('/src/Itinerary.jsx')
    const { default: Sections } = await server.ssrLoadModule('/src/Sections.jsx')
    const columns = [{ id: 'c', name: 'Ghi riêng' }]
    const trip = { mode: 'parts', columns: { itinerary: columns, hotel: columns }, days: [{ id: 'd', date: '', activities: [{ id: 'a', name: 'Walk', location: 'Park', part: 'Morning', values: { c: 'Bring water' } }] }], hotels: [{ id: 'h', name: 'Stay', location: 'Town', values: { c: 'Quiet' }, photos: [] }], votes: {} }
    const itinerary = renderToStaticMarkup(React.createElement(Itinerary, { trip, editable: false, busy: false, modal: {} }))
    const hotel = renderToStaticMarkup(React.createElement(Sections, { trip, sectionId: 'hotel', editable: false, busy: false, modal: {} }))
    for (const html of [itinerary, hotel]) {
      assert.match(html, /Ghi riêng/)
      assert.doesNotMatch(html, /aria-label="Sửa/)
    }
    assert.match(itinerary.match(/<dl class="itinerary-mobile-fields">[\s\S]*?<\/dl>/)[0], /Bring water/)
    assert.match(hotel.match(/<div class="mobile-card-details">[\s\S]*?<\/dl><\/div>/)[0], /Quiet/)
    assert.doesNotMatch(hotel, /<summary>Xem chi tiết<\/summary>/)
  } finally { await server.close() }
})

test('expense cards show amount, details, receipt access and appropriate permissions', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Sections } = await server.ssrLoadModule('/src/Sections.jsx')
    const row = { id: 'e', name: 'Bữa ăn', amount: 90000, payer: 'An', date: '2026-12-30', notes: 'Chung', bill: { url: '/bill.png' }, values: { c: 'Ăn trưa' } }
    const trip = { expenses: [row], fund: { initial: 100000, contributions: [] }, columns: { expenses: [{ id: 'c', name: 'Loại' }] } }
    for (const editable of [false, true]) {
      const html = renderToStaticMarkup(React.createElement(Sections, { trip, sectionId: 'expenses', editable, busy: false, modal: {} }))
      assert.match(html, /table-scroll mobile-card-table/)
      const details = html.match(/<details class="mobile-card-details">[\s\S]*?<\/details>/)?.[0] || ''
      assert.match(details, /An/)
      assert.match(details, /Ăn trưa/)
      assert.doesNotMatch(details, /Xem hóa đơn|<dt>Ngày<\/dt>|<dt>Số tiền<\/dt>|90\.000/)
      assert.match(html, /class="mobile-card-preview">90\.000/)
      assert.match(html, /class="mobile-card-receipt"[\s\S]*?Xem hóa đơn[\s\S]*?<\/button><\/div>\s*<details/)
      assert.match(html, /90\.000/)
      assert.match(html, /10\.000/)
      if (editable) assert.match(html, /aria-label="Sửa Bữa ăn"/)
      else assert.doesNotMatch(html, /aria-label="Sửa Bữa ăn"/)
    }
  } finally { await server.close() }
})

test('expense date groups keep same-day order and include undated entries', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Sections } = await server.ssrLoadModule('/src/Sections.jsx')
    const expenses = [
      { id: 'a', name: 'Late', date: '2026-12-31', amount: 1 },
      { id: 'b', name: 'Early one', date: '2026-12-30', amount: 2 },
      { id: 'c', name: 'Early two', date: '2026-12-30', amount: 3 },
      { id: 'd', name: 'Unknown', date: '', amount: 4 },
    ]
    const html = renderToStaticMarkup(React.createElement(Sections, { trip: { expenses, columns: {} }, sectionId: 'expenses', editable: false, busy: false, modal: {} }))
    assert.equal((html.match(/class="expense-date-heading"/g) || []).length, 3)
    const groups = [...html.matchAll(/<tbody>([\s\S]*?)<\/tbody>/g)].map(match => match[1])
    assert.equal(groups.length, 3)
    assert.match(groups[0], /30\/12\/2026[\s\S]*Early one[\s\S]*Early two/)
    assert.match(groups[1], /31\/12\/2026[\s\S]*Late/)
    assert.match(groups[2], /Chưa có ngày[\s\S]*Unknown/)
    assert.ok(html.indexOf('30/12/2026') < html.indexOf('Early one'))
    assert.ok(html.indexOf('Early one') < html.indexOf('Early two'))
    assert.ok(html.indexOf('Early two') < html.indexOf('31/12/2026'))
    assert.ok(html.indexOf('Late') < html.indexOf('Chưa có ngày'))
    assert.deepEqual(expenses.map(row => row.id), ['a', 'b', 'c', 'd'])
  } finally { await server.close() }
})

test('transit card details are displayed without a disclosure and include custom fields', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Sections } = await server.ssrLoadModule('/src/Sections.jsx')
    const trip = { transit: [{ id: 't', name: 'Bus', mode: 'Car', start: '08:00', pickup: 'Đà Lạt', phone: '123', values: { c: 'Gate 2' } }], columns: { transit: [{ id: 'c', name: 'Cổng' }] } }
    const html = renderToStaticMarkup(React.createElement(Sections, { trip, sectionId: 'transit', editable: false, busy: false, modal: {} }))
    const details = html.match(/<div class="mobile-card-details">[\s\S]*?<\/dl><\/div>/)?.[0] || ''
    assert.match(details, /Đà Lạt/)
    assert.match(details, /Gate 2/)
    assert.doesNotMatch(html, /<summary>Xem chi tiết<\/summary>/)
  } finally { await server.close() }
})
