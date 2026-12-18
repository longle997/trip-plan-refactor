import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('expense section hides the empty fund but preserves an existing fund', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Sections } = await server.ssrLoadModule('/src/Sections.jsx')
    const html = renderToStaticMarkup(React.createElement(Sections, { sectionId: 'expenses', trip: { expenses: [], columns: {} }, editable: true, busy: false, modal: {} }))
    assert.doesNotMatch(html, /Quỹ chuyến đi/)
    const withFund = renderToStaticMarkup(React.createElement(Sections, { sectionId: 'expenses', trip: { expenses: [], columns: {}, fund: { initial: 1000, contributions: [] } }, editable: true, busy: false, modal: {} }))
    assert.match(withFund, /Quỹ chuyến đi/)
  } finally { await server.close() }
})

test('fund balance preserves initial amount and reflects top-ups, edits and negative balances', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { fundTotals } = await server.ssrLoadModule('/src/Fund.jsx')
    const fund = { initial: 100000, contributions: [{ id: 'a', amount: 50000 }] }
    assert.deepEqual(fundTotals(fund, [{ amount: 200000 }]), { initial: 100000n, contributions: 50000n, spending: 200000n, balance: -50000n })
    assert.equal(fundTotals(fund, [{ amount: 20000 }]).balance, 130000n)
    assert.equal(fundTotals(fund, []).balance, 150000n)
    assert.equal(fund.initial, 100000)
  } finally { await server.close() }
})

test('fund creation and top-ups validate amounts and persist without changing the original', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Fund } = await server.ssrLoadModule('/src/Fund.jsx')
    let trip = { expenses: [{ amount: 200000 }], revision: 1 }
    let dialog
    const modal = { open: (_title, contents) => { dialog = contents }, close() {} }
    const save = async next => { trip = next }
    const open = () => {
      const tree = Fund({ trip, editable: true, busy: false, save, modal })
      const heading = React.Children.toArray(tree.props.children)[0]
      React.Children.toArray(heading.props.children).find(child => child.type === 'button').props.onClick()
    }
    open()
    assert.throws(() => dialog.props.onSave({ get: () => '-1' }), /số tiền/i)
    await dialog.props.onSave({ get: () => '100,000' })
    assert.equal(trip.fund.initial, 100000)
    open()
    assert.throws(() => dialog.props.onSave({ get: () => '0' }), /dương/i)
    await dialog.props.onSave({ get: key => key === 'date' ? '2026-12-06' : '75' })
    assert.equal(trip.fund.initial, 100000)
    assert.equal(trip.fund.contributions[0].amount, 75)
    assert.equal(trip.fund.contributions[0].date, '2026-12-06')
    const html = renderToStaticMarkup(React.createElement(Fund, { trip, editable: false, busy: false, save, modal }))
    assert.match(html, /Số dư hiện tại/)
    assert.doesNotMatch(html, /Thêm tiền/)
    assert.match(html, /fund-negative/)
  } finally { await server.close() }
})

test('editors can correct the initial fund and an individual top-up', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Fund } = await server.ssrLoadModule('/src/Fund.jsx')
    let trip = { revision: 2, expenses: [{ amount: 500 }], fund: { initial: 100, contributions: [{ id: 'a', amount: 50 }, { id: 'b', amount: 70 }] } }
    let dialog, options
    const modal = { open: (_title, contents) => { dialog = contents }, close() {} }
    const save = async (next, _message, opts) => { trip = next; options = opts }
    function buttons(node) {
      if (!React.isValidElement(node)) return []
      return [...(node.type === 'button' ? [node] : []), ...React.Children.toArray(node.props.children).flatMap(buttons)]
    }
    let controls = buttons(Fund({ trip, editable: true, busy: false, save, modal }))
    controls.find(button => button.props['aria-label'] === 'Sửa quỹ ban đầu').props.onClick()
    await dialog.props.onSave({ get: () => '200' })
    assert.equal(trip.fund.initial, 200)
    assert.equal(options.strictRevision, true)
    controls = buttons(Fund({ trip, editable: true, busy: false, save, modal }))
    controls.find(button => button.props['aria-label'] === 'Sửa khoản tiền đã thêm').props.onClick()
    buttons(dialog).find(button => button.props['aria-label'] === 'Sửa khoản thêm 1').props.onClick()
    assert.throws(() => dialog.props.onSave({ get: () => '0' }), /dương/i)
    await dialog.props.onSave({ get: key => key === 'date' ? '2026-12-07' : '75' })
    assert.deepEqual(trip.fund.contributions, [{ id: 'a', amount: 75, date: '2026-12-07' }, { id: 'b', amount: 70 }])
    assert.equal(buttons(Fund({ trip, editable: false, busy: false, save, modal })).length, 0)
  } finally { await server.close() }
})

test('expense actions have distinct menu labels and initial amount shares its edit row', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Sections } = await server.ssrLoadModule('/src/Sections.jsx')
    const { SectionMore } = await server.ssrLoadModule('/src/SectionNav.jsx')
    const trip = { expenses: [], columns: {}, fund: { initial: 100000, contributions: [{ id: 'a', amount: 20, date: '2026-12-08' }] } }
    const html = renderToStaticMarkup(React.createElement(Sections, { trip, sectionId: 'expenses', editable: true, busy: false, modal: {}, save() {} }))
    assert.match(html, /class="fund-initial-value"[\s\S]*?100\.000[\s\S]*?aria-label="Sửa quỹ ban đầu"/)
    assert.match(html, /aria-label="Tùy chọn bảng chi phí"/)
    assert.doesNotMatch(html, /Khoản 1:/)
    assert.doesNotMatch(html, /Các khoản tiền đã thêm|08\/12\/2026/)
    const tripMenu = renderToStaticMarkup(React.createElement(SectionMore, { add() {}, manage() {} }))
    assert.match(tripMenu, /aria-label="Tùy chọn chuyến đi"/)
  } finally { await server.close() }
})
