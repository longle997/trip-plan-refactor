import assert from 'node:assert/strict'
import test from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('settlement renders one primary and one secondary action in the shared workspace group', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { TableSection } = await server.ssrLoadModule('/src/Sections.jsx')
    const html = renderToStaticMarkup(React.createElement(TableSection, {
      trip: { columns: {}, people: [{ id: 'member', name: 'Thành viên thử' }], expenses: [] },
      sectionId: 'expenses', editable: true, role: 'owner', expenseView: 'settlement',
      onShowSettlement() {},
    }))
    const group = html.match(/<div[^>]*data-slot="workspace-actions"[^>]*>(.*?)<\/div>/)?.[1]
    assert.ok(group, 'settlement action buttons must share a reusable workspace action group')
    assert.match(group, /data-variant="default"[^>]*>[\s\S]*?Thêm đóng góp/)
    assert.match(group, /data-variant="outline"[^>]*>Chia tiền cuối chuyến/)
  } finally { await server.close() }
})
