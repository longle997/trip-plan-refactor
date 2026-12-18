import test from 'node:test'
import assert from 'node:assert/strict'
import { rowMenuPosition } from './row-menu-position.js'

test('row menu stays in the viewport and opens above when there is no room below', () => {
  assert.deepEqual(rowMenuPosition({ right: 390, top: 740, bottom: 780 }, { width: 190, height: 110 }, { width: 390, height: 800 }), { left: 192, top: 630 })
  assert.deepEqual(rowMenuPosition({ right: 100, top: 30, bottom: 60 }, { width: 190, height: 110 }, { width: 390, height: 800 }), { left: 8, top: 60 })
})
