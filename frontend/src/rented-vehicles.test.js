import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { newTrip, removeSection, rebaseTrip } from './model.js'

test('transit exposes a rented-vehicle subtab', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Sections } = await server.ssrLoadModule('/src/Sections.jsx')
    const html = renderToStaticMarkup(React.createElement(Sections, { sectionId: 'transit', trip: { transit: [], columns: {} }, editable: true, busy: false, modal: {} }))
    assert.match(html, /Xe thuê/)
    assert.match(html, /Phương tiện/)
  } finally { await server.close() }
})

test('transport table displays an optional name for existing and named rows', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Sections } = await server.ssrLoadModule('/src/Sections.jsx')
    const element = Sections({ sectionId: 'transit', trip: { transit: [{ id: 'a', name: 'Airport shuttle', mode: 'Car', start: '07:00', pickup: 'Hotel', values: {} }, { id: 'b', mode: 'Car', start: '08:00', pickup: 'Station', values: {} }], columns: {} }, editable: false, busy: false, modal: {} })
    const html = renderToStaticMarkup(element)
    assert.match(html, /Tên/)
    assert.match(html, /Airport shuttle/)
    assert.match(html, /Station/)
  } finally { await server.close() }
})

test('removing transit clears rented vehicles and rejects concurrent rental edits', () => {
  const trip = newTrip({ title: 'Trip', mode: 'parts', userId: 'u' })
  trip.rentalVehicles = [{ id: 'r', name: 'Car' }]
  trip.columns.rentalVehicles = [{ id: 'c' }]
  const removed = removeSection(trip, 'transit')
  assert.deepEqual(removed.rentalVehicles, [])
  assert.equal(removed.columns.rentalVehicles, undefined)
  const changed = { ...trip, rentalVehicles: [{ id: 'r', name: 'Van' }] }
  assert.throws(() => rebaseTrip(trip, removed, changed), /thay đổi/i)
  assert.throws(() => rebaseTrip(trip, changed, removed), /bị xóa/i)
})

test('rental table saves the requested fields and supports removal', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Sections } = await server.ssrLoadModule('/src/Sections.jsx')
    let trip = { transit: [], columns: {} }
    let dialog
    const modal = { open: (_title, contents) => { dialog = contents }, close() {} }
    const save = async next => { trip = next }
    const tree = () => { const element = Sections({ sectionId: 'rentalVehicles', trip, editable: true, busy: false, modal, save }); return element.type(element.props) }
    const find = (node, predicate) => {
      if (!node || typeof node !== 'object') return null
      if (predicate(node)) return node
      for (const child of React.Children.toArray(node.props?.children)) { const found = find(child, predicate); if (found) return found }
      return null
    }
    find(tree(), item => item.type?.name === 'SectionHeading').props.onAdd()
    const values = { name: 'Xe máy', phone: '123', location: 'Đà Lạt', pickupDate: '2026-12-01', returnDate: '2026-12-05' }
    await dialog.props.onSave({ get: key => values[key] ?? '', getAll: () => [] })
    assert.deepEqual(Object.fromEntries(Object.keys(values).map(key => [key, trip.rentalVehicles[0][key]])), values)
    const actions = find(tree(), item => item.type?.name === 'SectionRowActions')
    const renderedActions = actions.type(actions.props)
    const remove = find(renderedActions, item => item.type?.name === 'RemoveButton')
    const mobileRemove = find(renderedActions, item => item.type === 'button' && React.Children.toArray(item.props.children).includes('Xóa'))
    assert.equal(mobileRemove.props.onClick, remove.props.onClick)
    mobileRemove.props.onClick()
    await dialog.props.onSave()
    assert.deepEqual(trip.rentalVehicles, [])
  } finally { await server.close() }
})

test('transport displays arrival date with arrival time and tolerates old entries', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Sections } = await server.ssrLoadModule('/src/Sections.jsx')
    const trip = { columns: {}, transit: [{ id: 'a', name: 'Night bus', mode: 'Car', start: '22:00', arrival: '06:00', date: '2026-12-30', arrivalDate: '2026-12-31', pickup: 'Station' }, { id: 'b', name: 'Older', mode: 'Car', start: '08:00', arrival: '10:00', pickup: 'Stop' }] }
    const html = renderToStaticMarkup(React.createElement(Sections, { sectionId: 'transit', trip, editable: false, busy: false, modal: {} }))
    assert.match(html, /06:00[\s\S]*?31\/12\/2026/)
    assert.match(html, /Older/)
  } finally { await server.close() }
})

test('transport form saves and clears the optional arrival date independently', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { TableSection } = await server.ssrLoadModule('/src/Sections.jsx')
    let trip = { transit: [], columns: {} }
    let dialog
    const modal = { open: (_title, content) => { dialog = content }, close() {} }
    const save = async next => { trip = next }
    const tree = () => TableSection({ trip, sectionId: 'transit', editable: true, busy: false, modal, save })
    const find = (node, predicate) => {
      if (!node || typeof node !== 'object') return null
      if (predicate(node)) return node
      for (const child of React.Children.toArray(node.props?.children)) { const found = find(child, predicate); if (found) return found }
      return null
    }
    find(tree(), item => item.type?.name === 'SectionHeading').props.onAdd()
    assert.ok(find(dialog, item => item.props?.field?.name === 'arrivalDate'))
    const values = { name: 'Night bus', mode: 'Car', start: '22:00', arrival: '06:00', date: '2026-12-30', arrivalDate: '2026-12-31', pickup: 'Station', phone: '' }
    await dialog.props.onSave({ get: key => values[key] ?? '', getAll: () => [] })
    assert.equal(trip.transit[0].arrivalDate, '2026-12-31')
    find(tree(), item => item.type?.name === 'SectionRowActions').props.onEdit()
    assert.equal(find(dialog, item => item.props?.field?.name === 'arrivalDate').props.value, '2026-12-31')
    values.arrivalDate = ''
    await dialog.props.onSave({ get: key => values[key] ?? '', getAll: () => [] })
    assert.equal(trip.transit[0].arrivalDate, '')
    assert.equal(trip.transit[0].date, '2026-12-30')
  } finally { await server.close() }
})
