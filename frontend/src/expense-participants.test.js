import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { formatMoney } from './model.js'

test('expense participant names appear in a desktop column and mobile details', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Sections } = await server.ssrLoadModule('/src/Sections.jsx')
    const people = [{ id: 'a', name: 'Long' }, { id: 'b', name: 'Nhi' }, { id: 'c', name: 'An' }]
    const trip = { people, expenses: [{ id: 'e', name: 'Ăn trưa', amount: 60, payer: 'Long', date: '', time: '14:35', notes: '', values: {} }], columns: {},
      settlement: { people, expenses: { e: { mode: 'selected', participantIds: ['a', 'b', 'c'] } }, deposits: [], version: 1 } }
    const html = renderToStaticMarkup(React.createElement(Sections, { trip, sectionId: 'expenses', editable: false, busy: false, modal: {} }))
    assert.match(html, /<th[^>]*>.*Người tham gia.*<\/th>/)
    assert.match(html, />Tất cả thành viên</)
    assert.doesNotMatch(html, /class="expense-participants"/)
    assert.doesNotMatch(html, /\+1/)
    const mobile = html.match(/<details class="mobile-card-details">[\s\S]*?<\/details>/)?.[0] || ''
    assert.match(mobile, /<dt>Người tham gia<\/dt><dd>Tất cả thành viên<\/dd>/)
    assert.match(mobile, /<dt>Giờ<\/dt><dd>14:35<\/dd>/)
    assert.doesNotMatch(html, /3 người tham gia/)
  } finally { await server.close() }
})

test('expense participant names list a subset and keep extra names in the disclosure', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Sections } = await server.ssrLoadModule('/src/Sections.jsx')
    const people = [{ id: 'a', name: 'Long' }, { id: 'b', name: 'Nhi' }, { id: 'c', name: 'An' }, { id: 'd', name: 'Minh' }]
    const trip = { people, expenses: [{ id: 'e', name: 'Ăn trưa', amount: 60, payer: 'Long', date: '', time: '', notes: '', values: {} }], columns: {},
      settlement: { people, expenses: { e: { mode: 'selected', participantIds: ['a', 'b', 'c'] } }, deposits: [], version: 1 } }
    const html = renderToStaticMarkup(React.createElement(Sections, { trip, sectionId: 'expenses', editable: false, busy: false, modal: {} }))
    assert.match(html, /class="expense-participants"[\s\S]*aria-label="Xem người tham gia: Long, Nhi"[\s\S]*Long, Nhi[\s\S]*An/)
    assert.doesNotMatch(html, /Tất cả thành viên/)
    const mobile = html.match(/<details class="mobile-card-details">[\s\S]*?<\/details>/)?.[0] || ''
    assert.match(mobile, /<dt>Người tham gia<\/dt><dd>Long, Nhi, An<\/dd>/)
  } finally { await server.close() }
})

test('participant names follow current members for all, and retain archived members for a selection', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { expenseIncludesAllMembers, expenseParticipantDisplay, expenseParticipantNames } = await server.ssrLoadModule('/src/Sections.jsx')
    const trip = { people: [{ id: 'a', name: 'Long' }], settlement: { people: [{ id: 'a', name: 'Long cũ' }, { id: 'b', name: 'Nhi' }], expenses: { e: { mode: 'selected', participantIds: ['a', 'b', 'missing'] } } } }
    assert.deepEqual(expenseParticipantNames(trip, 'e'), ['Long', 'Nhi', 'Không rõ thành viên'])
    assert.equal(expenseIncludesAllMembers(trip, 'e'), false)
    assert.equal(expenseParticipantDisplay(trip, 'e'), 'Long, Nhi, Không rõ thành viên')
    assert.deepEqual(expenseParticipantNames(trip, 'other'), ['Long'])
    assert.equal(expenseIncludesAllMembers(trip, 'other'), true)
    assert.equal(expenseParticipantDisplay(trip, 'other'), 'Tất cả thành viên')
    assert.deepEqual(expenseParticipantNames({ people: [] }, 'other'), [])
    assert.equal(expenseIncludesAllMembers({ people: [] }, 'other'), false)
    assert.equal(expenseParticipantDisplay({ people: [] }, 'other'), 'Chưa có thành viên')
  } finally { await server.close() }
})

test('expense search filters khoản chi and keeps totals, fund, and suggestions', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Sections } = await server.ssrLoadModule('/src/Sections.jsx')
    const lunch = { id: 'e1', name: 'Ăn trưa', amount: 60000, payer: 'Long', date: '2026-12-30', time: '', notes: 'voucher', values: {} }
    const taxi = { id: 'e2', name: 'Taxi', amount: 25000, payer: 'Nhi', date: '2026-12-31', time: '', notes: '', values: {} }
    const trip = {
      people: [{ id: 'a', name: 'Long' }],
      expenses: [lunch, taxi],
      fund: { initial: 100000, contributions: [] },
      columns: {},
    }
    const props = { trip, sectionId: 'expenses', editable: true, busy: false, modal: {}, save() {} }
    const filtered = renderToStaticMarkup(React.createElement(Sections, { ...props, initialSearch: 'taxi' }))
    assert.match(filtered, />Taxi</)
    assert.doesNotMatch(filtered, /Ăn trưa</)
    assert.match(filtered, /<label for="[^"]+">Tìm kiếm<\/label>/)
    assert.match(filtered, /type="search"/)
    assert.match(filtered, /autoComplete="off"/i)
    assert.match(filtered, /placeholder="Tìm khoản chi"/)
    assert.doesNotMatch(filtered, /<datalist/)
    assert.doesNotMatch(filtered, /list="/)
    assert.match(filtered, /role="listbox"/)
    assert.match(filtered, /<button type="button"[^>]*>Taxi<\/button>/)
    assert.match(filtered, /Thêm khoản chi/)
    assert.match(filtered, /class="fund-card"/)
    const total = filtered.match(/class="expense-total"[^>]*>Tổng cộng <strong>([^<]*)<\/strong>/)
    assert.equal(total?.[1], formatMoney(85000))
    const spent = filtered.match(/<span>Đã chi<\/span><strong>([^<]*)<\/strong>/)
    assert.equal(spent?.[1], formatMoney(85000))

    const emptyQuery = renderToStaticMarkup(React.createElement(Sections, props))
    assert.match(emptyQuery, /Ăn trưa/)
    assert.match(emptyQuery, /Taxi/)
    assert.doesNotMatch(emptyQuery, /Không tìm thấy khoản chi/)
    assert.doesNotMatch(emptyQuery, /<datalist/)
    assert.doesNotMatch(emptyQuery, /role="listbox"/)
    assert.doesNotMatch(emptyQuery, /list="/)

    const noMatch = renderToStaticMarkup(React.createElement(Sections, { ...props, initialSearch: 'không có khoản' }))
    assert.match(noMatch, /Không tìm thấy khoản chi/)
    assert.doesNotMatch(noMatch, /Chưa có dữ liệu/)
    assert.match(noMatch, /Thêm khoản chi/)
    assert.equal(noMatch.match(/class="expense-total"[^>]*>Tổng cộng <strong>([^<]*)<\/strong>/)?.[1], formatMoney(85000))

    const emptySection = renderToStaticMarkup(React.createElement(Sections, {
      ...props, trip: { ...trip, expenses: [] }, initialSearch: '',
    }))
    assert.match(emptySection, /Chưa có dữ liệu\. Hãy thêm một dòng\./)
    assert.doesNotMatch(emptySection, /Không tìm thấy khoản chi/)
  } finally { await server.close() }
})
