import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('hotel custom columns are visible to all and manageable by editors', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Sections } = await server.ssrLoadModule('/src/Sections.jsx')
    const trip = { columns: { hotel: [{ id: 'price', name: 'Giá', type: 'text' }] }, hotels: [{ id: 'h', name: 'Hotel', location: 'Kyoto', photos: [], values: { price: '100' } }], votes: {} }
    const render = editable => renderToStaticMarkup(React.createElement(Sections, { trip, sectionId: 'hotel', editable, busy: false, user: null, modal: {}, save() {} }))
    const editor = render(true)
    assert.match(editor, /Thêm cột/)
    assert.match(editor, /Xóa cột Giá/)
    assert.match(editor, /aria-label="Sửa Giá"[^>]*>100</)
    const viewer = render(false)
    assert.doesNotMatch(viewer, /Thêm cột|Xóa cột Giá/)
    assert.match(viewer, /Giá/)
    assert.match(viewer, />100</)
  } finally { await server.close() }
})

function findElement(node, predicate) {
  if (!node || typeof node !== 'object') return null
  if (predicate(node)) return node
  for (const child of React.Children.toArray(node.props?.children)) {
    const found = findElement(child, predicate)
    if (found) return found
  }
  return null
}

test('hotel column changes and form values persist, and removal clears values', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Sections } = await server.ssrLoadModule('/src/Sections.jsx')
    const column = { id: 'price', name: 'Giá', type: 'text' }
    let trip = { columns: {}, hotels: [], votes: {} }
    let dialog
    const modal = { open: (_title, content) => { dialog = content }, close() {} }
    const save = async next => { trip = next }
    function tree() {
      const hotel = Sections({ trip, sectionId: 'hotel', editable: true, busy: false, user: null, modal, save })
      return hotel.type(hotel.props)
    }
    function controls() { return findElement(tree(), node => node.type?.name === 'ColumnControls') }
    await controls().props.onChange([column], row => row)
    assert.deepEqual(trip.columns.hotel, [column])
    assert.deepEqual(trip.hotels, [])
    const heading = findElement(tree(), node => node.type?.name === 'SectionHeading')
    heading.props.onAdd()
    const form = dialog
    await form.props.onSave({ get: key => ({ name: 'Hotel', location: 'Kyoto', phone: '', 'column-price': '100' })[key], getAll: () => [] })
    assert.equal(trip.hotels[0].values.price, '100')
    const control = controls()
    const rendered = control.type(control.props)
    const remove = findElement(rendered, node => node.type === 'button' && node.props['aria-label'] === 'Xóa cột')
    remove.props.onClick()
    await dialog.props.onSave({ get: () => 'price' })
    assert.deepEqual(trip.columns.hotel, [])
    assert.deepEqual(trip.hotels[0].values, {})
  } finally { await server.close() }
})
