import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fitImage, ImageSizeError } from '../src/features/attachments/fit-image.ts'
import { MAX_PHOTO_SOURCE_BYTES, photoMime } from '../src/features/attachments/photo-file.ts'
import { fitWorkbookPictures, MAX_UPLOAD_PICTURE_BYTES, WorkbookPictureError, type WorkbookPicture } from '../src/features/excel/workbook-images.ts'

test('accepts bounded receipt formats and uses extensions only when MIME is missing', () => {
  const file = (name: string, type: string, size = 16) => ({ name, type, size })
  assert.equal(photoMime(file('receipt.png', 'image/png')), 'image/png')
  assert.equal(photoMime(file('receipt.webp', '')), 'image/webp')
  assert.equal(photoMime(file('receipt.JPG', '')), 'image/jpeg')
  assert.equal(photoMime(file('receipt.gif', 'image/gif')), 'image/gif')
  assert.equal(photoMime(file('receipt.svg', 'image/svg+xml')), null)
  assert.equal(photoMime(file('receipt.png', 'text/plain')), null)
  assert.equal(photoMime(file('receipt.png', 'image/png', 0)), null)
  assert.equal(photoMime(file('receipt.png', 'image/png', MAX_PHOTO_SOURCE_BYTES + 1)), null)
})

function fakeImage(width: number, height: number, encodedSize: (width: number, quality: number) => number) {
  const encoded: [number, number, number][] = []
  return {
    encoded,
    open: async () => ({
      width, height, close: () => {},
      toJpeg: async (w: number, h: number, quality: number) => {
        encoded.push([w, h, quality])
        return new Blob([new Uint8Array(encodedSize(w, quality))], { type: 'image/jpeg' })
      },
    }),
  }
}

test('a small image is uploaded unchanged, so the server still converts GIF and WebP to PNG', async () => {
  const image = fakeImage(800, 600, () => 1)
  const source = new Blob([new Uint8Array(100)])
  for (const mime of ['image/png', 'image/jpeg', 'image/gif', 'image/webp']) {
    assert.deepEqual(await fitImage(source, mime, 100, image.open), { blob: source, mimeType: mime })
  }
  assert.equal(image.encoded.length, 0)
})

test('large or high-resolution photos are redrawn as a JPEG that fits', async () => {
  for (const [mime, width, size] of [['image/jpeg', 4000, 200], ['image/jpeg', 6000, 50], ['image/webp', 1600, 50], ['image/gif', 1600, 50]] as const) {
    const image = fakeImage(width, width / 2, () => 90)
    const result = await fitImage(new Blob([new Uint8Array(size)]), mime, 100, image.open)
    assert.equal(result.mimeType, 'image/jpeg')
    assert.deepEqual(image.encoded, [[Math.min(width, 2048), Math.min(width, 2048) / 2, 0.85]])
  }
  const stubborn = fakeImage(4000, 3000, w => w > 1280 ? 500 : 80)
  assert.equal((await fitImage(new Blob([new Uint8Array(500)]), 'image/jpeg', 100, stubborn.open)).blob.size, 80)
  assert.deepEqual(stubborn.encoded.at(-1), [1280, 960, 0.7])
  await assert.rejects(fitImage(new Blob([new Uint8Array(500)]), 'image/jpeg', 100, fakeImage(100, 100, () => 500).open), ImageSizeError)
})

test('workbook pictures share one upload budget and keep their rows and order', async () => {
  const picture = (row: number, size: number): WorkbookPicture => ({ key: 'hotels', row, mime: 'image/jpeg', bytes: new Uint8Array(size) })
  const shares: number[] = []
  const fit = async (source: Blob, _mime: string, maxBytes: number) => {
    shares.push(maxBytes)
    return { blob: source.size <= maxBytes ? source : new Blob([new Uint8Array(maxBytes)]), mimeType: 'image/jpeg' as const }
  }
  const result = await fitWorkbookPictures([picture(2, 4_000_000), picture(3, 100_000), picture(4, 4_000_000)], fit)
  assert.deepEqual(result.map(item => [item.row, item.bytes.length]), [[2, 1_450_000], [3, 100_000], [4, 1_450_000]])
  assert.equal(result.reduce((sum, item) => sum + item.bytes.length, 0), MAX_UPLOAD_PICTURE_BYTES)
  const unchanged = [picture(2, 2_000_000), picture(3, 900_000)]
  assert.deepEqual((await fitWorkbookPictures(unchanged, fit)).map(item => item.bytes.length), [2_000_000, 900_000])
  await assert.rejects(fitWorkbookPictures(unchanged, async () => { throw new ImageSizeError() }),
    error => error instanceof WorkbookPictureError && error.code === 'imageSize')
})
