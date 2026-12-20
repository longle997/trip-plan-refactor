import assert from 'node:assert/strict'
import test from 'node:test'
import { workbookCanSubmit } from '../src/features/excel/workbook-confirmation.ts'

test('a present header-only tab can be replaced explicitly, never appended', () => {
  assert.equal(workbookCanSubmit('replace', { people: [] }, true), true)
  assert.equal(workbookCanSubmit('append', { people: [] }, true), false)
})
test('no recognized sheets or missing confirmation cannot submit', () => {
  assert.equal(workbookCanSubmit('replace', {}, true), false)
  assert.equal(workbookCanSubmit('append', { people: [{}] }, false), false)
  assert.equal(workbookCanSubmit('append', undefined, true), false)
  assert.equal(workbookCanSubmit('append', { people: [{}] }, true), true)
})
