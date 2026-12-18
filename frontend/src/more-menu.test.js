import test from 'node:test'
import assert from 'node:assert/strict'
import { dismissOnFocusExit, dismissOnOutsidePointer } from './more-menu.js'

test('a focus loss without a new target does not dismiss a menu before a touch action', () => {
  const menu = { open: true, contains: target => target === 'inside' }
  dismissOnFocusExit(menu, null)
  assert.equal(menu.open, true)
  dismissOnFocusExit(menu, 'inside')
  assert.equal(menu.open, true)
  dismissOnFocusExit(menu, 'outside')
  assert.equal(menu.open, false)
})

test('pointer interaction outside closes a menu; an inside tap keeps it open', () => {
  const menu = { open: true, contains: target => target === 'inside' }
  dismissOnOutsidePointer(menu, 'inside')
  assert.equal(menu.open, true)
  dismissOnOutsidePointer(menu, 'outside')
  assert.equal(menu.open, false)
})
