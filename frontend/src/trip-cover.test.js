import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('trip cover defaults to the illustration and only editors can change it', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: TripCover } = await server.ssrLoadModule('/src/TripCover.jsx')
    const props = { trip: { title: 'Trip' }, busy: false, modal: {}, update() {} }
    const viewer = renderToStaticMarkup(React.createElement(TripCover, { ...props, editable: false }))
    const editor = renderToStaticMarkup(React.createElement(TripCover, { ...props, editable: true }))
    assert.match(viewer, /Bản đồ minh họa/)
    assert.doesNotMatch(viewer, /Thêm ảnh/)
    assert.match(editor, /Thêm ảnh/)
    const uploaded = renderToStaticMarkup(React.createElement(TripCover, { ...props, editable: false, trip: { title: 'Trip', coverImage: { url: 'https://example.test/photo.jpg', name: 'photo' } } }))
    assert.match(uploaded, /src="https:\/\/example\.test\/photo\.jpg"/)
    assert.doesNotMatch(uploaded, /Bản đồ minh họa/)
  } finally { await server.close() }
})

test('upload saves the selected image and reset restores the default', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: TripCover } = await server.ssrLoadModule('/src/TripCover.jsx')
    let trip = { title: 'Trip' }
    let dialog
    const file = { name: 'view.jpg', size: 10, type: 'image/jpeg' }
    const image = { id: 'image', name: file.name, url: 'data:image/jpeg;base64,AA' }
    const modal = { open: (_title, content) => { dialog = content }, close() {}, upload: async input => { assert.equal(input, file); return image } }
    const update = async next => { trip = next }
    const buttons = () => React.Children.toArray(TripCover({ trip, editable: true, busy: false, modal, update }).props.children).flatMap(item => item?.props?.children && item.type === 'div' ? React.Children.toArray(item.props.children) : [])
    buttons().find(button => button.props.children === 'Thêm ảnh').props.onClick()
    await assert.rejects(dialog.props.onSave({ get: () => null }), /Chọn ảnh/)
    assert.equal(trip.coverImage, undefined)
    await dialog.props.onSave({ get: () => file })
    assert.deepEqual(trip.coverImage, image)
    buttons().find(button => button.props.children === 'Dùng ảnh mặc định').props.onClick()
    await dialog.props.onSave()
    assert.equal(trip.coverImage, null)
  } finally { await server.close() }
})
