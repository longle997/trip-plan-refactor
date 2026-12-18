import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('mobile navigation exposes primary trip tabs and editor section actions in a more menu', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: SectionNav, SectionMore } = await server.ssrLoadModule('/src/SectionNav.jsx')
    const props = { trip: { customSections: [] }, selected: 'hotel', select() {}, add() {}, manage() {} }
    const editor = renderToStaticMarkup(React.createElement(SectionNav, props))
    assert.match(editor, /class="sections-bar"/)
    assert.match(editor, /data-section="hotel" aria-current="page"/)
    const menu = renderToStaticMarkup(React.createElement(SectionMore, props))
    assert.doesNotMatch(editor, /class="section-more"/)
    assert.match(menu, /aria-label="Tùy chọn chuyến đi"/)
    assert.match(menu, /Thêm mục/)
    assert.match(menu, /Sắp xếp mục/)
    const viewer = renderToStaticMarkup(React.createElement(SectionNav, { ...props, add: undefined, manage: undefined }))
    assert.doesNotMatch(viewer, /section-more|Thêm mục|Sắp xếp mục/)
    assert.equal(renderToStaticMarkup(React.createElement(SectionMore, {})), '')
  } finally { await server.close() }
})

test('trip actions hide Excel import and respect owner and editor permissions', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { SectionMore, tripNavigationActions } = await server.ssrLoadModule('/src/SectionNav.jsx')
    const callbacks = { onImport() {}, onManageLinks() {}, onDelete() {} }
    const ownerActions = tripNavigationActions({ role: 'owner', busy: true, ...callbacks })
    assert.deepEqual(ownerActions.map(action => action.label), ['Nhập Excel', 'Quản lý liên kết', 'Xóa chuyến đi'])
    assert.deepEqual(ownerActions.map(action => action.disabled), [true, false, true])
    const editorActions = tripNavigationActions({ role: 'editor', busy: false, ...callbacks })
    assert.deepEqual(editorActions.map(action => action.label), ['Nhập Excel'])
    assert.deepEqual(tripNavigationActions({ role: 'viewer', busy: false, ...callbacks }), [])
    const html = renderToStaticMarkup(React.createElement(SectionMore, { add() {}, manage() {}, mobileActions: ownerActions }))
    const menu = html.match(/<details class="section-more">[\s\S]*?<\/details>/)?.[0] || ''
    for (const action of ownerActions) assert.match(menu, new RegExp(action.label))
  } finally { await server.close() }
})
