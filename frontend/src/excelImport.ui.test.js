import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { previewLines } from './excelImport.js'

test('Excel import form exposes replace/append radios and Vietnamese copy', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: ExcelImport } = await server.ssrLoadModule('/src/ExcelImport.jsx')
    const html = renderToStaticMarkup(React.createElement(ExcelImport, { trip: {}, save() {}, close() {}, upload() {} }))
    assert.match(html, /excel-import/)
    assert.match(html, /Cách nhập/)
    assert.match(html, /<fieldset class="excel-import-modes"/)
    assert.match(html, /value="replace"/)
    assert.match(html, /value="append"/)
    assert.match(html, /Thay thế/)
    assert.match(html, /Thêm vào/)
    assert.match(html, /Xóa dữ liệu hiện tại trên các trang tính có trong tệp/)
    assert.match(html, /Giữ dữ liệu cũ, chỉ thêm dòng mới/)
    assert.match(html, /Tải mẫu Excel/)
    assert.match(html, /Chèn ảnh/)
    assert.match(html, /excel-import-file/)
    assert.match(html, /Chọn tệp Excel \.xlsx/)
    assert.match(html, /Tối đa 25 MB/)
    assert.match(html, /Xác nhận thay thế/)
    assert.match(html, /type="radio"/)
    assert.doesNotMatch(html, /class="field"/)
    assert.doesNotMatch(html, /excel-import-file">\s*<input class="visually-hidden"/)
    assert.match(previewLines({ hotels: [] }, 'replace').join(' '), /0 dòng — sẽ xóa/)
  } finally { await server.close() }
})
