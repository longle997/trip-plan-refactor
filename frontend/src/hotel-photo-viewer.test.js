import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('hotel photo preview starts at the selected image and offers bounded navigation', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { HotelPhotoViewer, nextPhotoIndex } = await server.ssrLoadModule('/src/Sections.jsx')
    assert.equal(typeof HotelPhotoViewer, 'function', 'hotel photo preview should be navigable')
    const photos = [{ id: '1', url: '/one.jpg' }, { id: '2', url: '/two.jpg' }, { id: '3', url: '/three.jpg' }]
    const html = renderToStaticMarkup(React.createElement(HotelPhotoViewer, { photos, initialIndex: 1, hotelName: 'Hotel' }))
    assert.match(html, /src="\/two\.jpg"/)
    assert.match(html, /2 \/ 3/)
    assert.match(html, /Ảnh trước/)
    assert.match(html, /Ảnh tiếp theo/)
    assert.equal(nextPhotoIndex(0, -1, 3), 0)
    assert.equal(nextPhotoIndex(1, 1, 3), 2)
    assert.equal(nextPhotoIndex(2, 1, 3), 2)
    const one = renderToStaticMarkup(React.createElement(HotelPhotoViewer, { photos: [photos[0]], initialIndex: 0, hotelName: 'Hotel' }))
    assert.doesNotMatch(one, /Ảnh tiếp theo/)
    assert.doesNotMatch(one, /Xóa ảnh/)
    const editor = renderToStaticMarkup(React.createElement(HotelPhotoViewer, { photos, initialIndex: 1, hotelName: 'Hotel', onDelete() {} }))
    assert.match(editor, /Xóa ảnh/)
    const singleEditor = renderToStaticMarkup(React.createElement(HotelPhotoViewer, { photos: [photos[0]], initialIndex: 0, hotelName: 'Hotel', onDelete() {} }))
    assert.match(singleEditor, /Xóa ảnh/)
  } finally { await server.close() }
})

test('each hotel thumbnail opens its own photo in that hotel gallery for viewers and editors', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Sections, HotelPhotoViewer } = await server.ssrLoadModule('/src/Sections.jsx')
    const photos = [{ id: '1', url: '/one.jpg' }, { id: '2', url: '/two.jpg' }]
    const trip = { columns: {}, hotels: [{ id: 'h', name: 'Hotel', photos }], votes: {} }
    for (const editable of [false, true]) {
      let opened
      const element = Sections({ trip, sectionId: 'hotel', editable, busy: false, modal: { open: (_title, content) => { opened = content } }, save() {} })
      const tree = element.type(element.props)
      const findPhotoCell = node => {
        if (!node || typeof node !== 'object') return null
        if (node.type === 'td' && node.props.className === 'hotel-photo-cell') return node
        return React.Children.toArray(node.props?.children).map(findPhotoCell).find(Boolean) || null
      }
      assert.ok(findPhotoCell(tree), 'hotel thumbnails should share one photo cell for mobile and desktop')
      const find = node => {
        if (!node || typeof node !== 'object') return []
        const self = node.type === 'button' && node.props.className === 'hotel-photo' ? [node] : []
        return [...self, ...React.Children.toArray(node.props?.children).flatMap(find)]
      }
      const thumbnails = find(tree)
      assert.equal(thumbnails.length, 2)
      for (const [index, thumbnail] of thumbnails.entries()) {
        thumbnail.props.onClick()
        assert.equal(opened.type, HotelPhotoViewer)
        assert.equal(opened.props.initialIndex, index % photos.length)
        assert.equal(opened.props.photos, photos)
      }
    }
  } finally { await server.close() }
})

test('editors can confirm removal of one hotel photo while viewers cannot', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Sections } = await server.ssrLoadModule('/src/Sections.jsx')
    const photos = [{ id: '1', url: '/one.jpg' }, { id: '2', url: '/two.jpg' }]
    const trip = { columns: {}, hotels: [{ id: 'h', name: 'Hotel', photos }, { id: 'other', name: 'Other', photos: [photos[0]] }], votes: {} }
    let dialog, saved, options
    const modal = { open: (_title, content) => { dialog = content }, close() {} }
    const save = async (next, _message, opts) => { saved = next; options = opts }
    const tree = editable => { const element = Sections({ trip, sectionId: 'hotel', editable, busy: false, modal, save }); return element.type(element.props) }
    const find = (node, predicate) => {
      if (!node || typeof node !== 'object') return null
      if (predicate(node)) return node
      for (const child of React.Children.toArray(node.props?.children)) { const found = find(child, predicate); if (found) return found }
      return null
    }
    const viewerThumbnail = find(tree(false), node => node.type === 'button' && node.props.className === 'hotel-photo')
    viewerThumbnail.props.onClick()
    assert.equal(dialog.props.onDelete, undefined)
    const editorThumbnail = find(tree(true), node => node.type === 'button' && node.props.className === 'hotel-photo')
    editorThumbnail.props.onClick()
    assert.equal(typeof dialog.props.onDelete, 'function')
    dialog.props.onDelete(photos[0])
    assert.equal(saved, undefined)
    await dialog.props.onSave()
    assert.deepEqual(saved.hotels[0].photos, [photos[1]])
    assert.deepEqual(saved.hotels[1].photos, [photos[0]])
    assert.deepEqual(trip.hotels[0].photos, photos)
    assert.equal(options.strictRevision, true)
  } finally { await server.close() }
})
