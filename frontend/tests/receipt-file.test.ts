import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MAX_PHOTO_BYTES, photoMime } from '../src/features/attachments/photo-file.ts'

test('accepts bounded receipt formats and uses extensions only when MIME is missing', () => {
  const file = (name: string, type: string, size = 16) => ({ name, type, size })
  assert.equal(photoMime(file('receipt.png', 'image/png')), 'image/png')
  assert.equal(photoMime(file('receipt.webp', '')), 'image/webp')
  assert.equal(photoMime(file('receipt.JPG', '')), 'image/jpeg')
  assert.equal(photoMime(file('receipt.gif', 'image/gif')), 'image/gif')
  assert.equal(photoMime(file('receipt.svg', 'image/svg+xml')), null)
  assert.equal(photoMime(file('receipt.png', 'text/plain')), null)
  assert.equal(photoMime(file('receipt.png', 'image/png', 0)), null)
  assert.equal(photoMime(file('receipt.png', 'image/png', MAX_PHOTO_BYTES + 1)), null)
})
