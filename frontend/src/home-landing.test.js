import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

async function renderHome(props) {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: Home } = await server.ssrLoadModule('/src/Home.jsx')
    return renderToStaticMarkup(React.createElement(Home, {
      openCreate() {},
      openTrip() {},
      openSample() {},
      signIn() {},
      signOut() {},
      home() {},
      navigate() {},
      error: '',
      busy: false,
      ...props,
    }))
  } finally { await server.close() }
}

test('signed-out home follows the Stitch landing copy and keeps prototype-only actions out', async () => {
  const html = await renderHome({ user: null })
  assert.match(html, /Cùng nhau lên kế hoạch\. Cùng nhau khám phá\./)
  assert.match(html, /Lên kế hoạch du lịch nhóm/)
  assert.match(html, /Tạo chuyến đi/)
  assert.match(html, /Mở chuyến đi/)
  assert.match(html, /id="preview-itinerary"/)
  assert.match(html, /Cuối tuần giữa rừng thông/)
  assert.match(html, /id="open-trip"/)
  assert.match(html, /Mở chuyến đi đã có/)
  assert.match(html, /Truy cập nhanh/)
  assert.match(html, /#\/trip\/ten-chuyen-di/)
  assert.match(html, /#\/trip\/…/)
  assert.doesNotMatch(html, /tripplan\.vn/)
  assert.doesNotMatch(html, /mã chuyến đi/)
  assert.match(html, /disabled/)
  assert.doesNotMatch(html, /Thử liên kết mẫu/)
  assert.doesNotMatch(html, /Thử trạng thái lỗi/)
  assert.doesNotMatch(html, /Chuyến đi của bạn/)
  assert.doesNotMatch(html, /paper-note/)
})

test('signed-in home greets the account and lists trips without invented people counts', async () => {
  const html = await renderHome({
    user: { id: 'user-1', email: 'minh.anh@example.com', user_metadata: { full_name: 'Minh Anh' } },
  })
  assert.match(html, /Chào Minh Anh, sẵn sàng cho chuyến đi tiếp theo\?/)
  assert.match(html, /Chuyến đi của bạn/)
  assert.match(html, /Đăng xuất/)
  assert.match(html, /Đang tải chuyến đi/)
  assert.match(html, /Mở chuyến đi từ liên kết chia sẻ/)
  assert.doesNotMatch(html, /Thử liên kết mẫu/)
  const source = await readFile(new URL('./Home.jsx', import.meta.url), 'utf8')
  assert.match(source, /list\.trips\.map\(trip =>/)
  assert.doesNotMatch(source, /trip\.(people|members|cover|memberCount)/)
})

test('home fonts and Stitch color tokens stay on the landing surface', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8')
  const css = await readFile(new URL('./styles.css', import.meta.url), 'utf8')
  assert.match(html, /Be\+Vietnam\+Pro/)
  assert.match(html, /Noto\+Serif/)
  assert.match(css, /--green: #194D3A/)
  assert.match(css, /--paper: #F8F7F2/)
  assert.match(css, /--delete: #B42318/)
  assert.doesNotMatch(css, /--clay/)
  assert.equal([...css.matchAll(/:root\s*\{/g)].length, 1)
  assert.match(css, /\.home-screen\.react-home \.home-title/)
  assert.match(css, /Noto Serif/)
})
