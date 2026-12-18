import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('amount inputs show comma grouping and parse whole numbers safely', async () => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' })
  try {
    const { default: NumberInput, formatNumberInput, parseNumberInput } = await server.ssrLoadModule('/src/NumberInput.jsx')
    assert.equal(formatNumberInput('100000000'), '100,000,000')
    assert.equal(formatNumberInput('1000.5'), '1000.5')
    assert.equal(parseNumberInput('100,000,000'), 100000000)
    assert.ok(Number.isNaN(parseNumberInput('1.5')))
    assert.ok(Number.isNaN(parseNumberInput('-100')))
    assert.ok(Number.isNaN(parseNumberInput('1,2')))
    const html = renderToStaticMarkup(React.createElement(NumberInput, { name: 'amount', defaultValue: 100000000, required: true }))
    assert.match(html, /value="100,000,000"/)
    assert.match(html, /inputMode="numeric"/i)
  } finally { await server.close() }
})
