import assert from 'node:assert/strict'
import test from 'node:test'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import read from 'read-excel-file/node'
import write from 'write-excel-file/node'
import { extractWorkbookImages, WorkbookPictureError } from '../src/features/excel/workbook-images.ts'
import { parseTripWorkbook, TRIP_WORKBOOK_SHEETS, validateTripWorkbookContainer } from '../src/features/excel/trip-workbook.ts'

const contents = 'http://schemas.openxmlformats.org/package/2006/relationships'
const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const drawing = 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing'
const drawingMain = 'http://schemas.openxmlformats.org/drawingml/2006/main'
const photo = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'))

async function book({ anchor = 2, repeat = false, external = false, unmapped = false, unsupported = false, name = 'image1.png' } = {}) {
  const spec = unsupported ? TRIP_WORKBOOK_SHEETS.people : repeat ? TRIP_WORKBOOK_SHEETS.expenses : TRIP_WORKBOOK_SHEETS.hotels
  const targetRow = unsupported ? ['Lan', ''] : repeat ? ['Taxi', 5, 'Lan'] : ['Hotel', 'Place', '']
  const bytes = await write([{ sheet: spec.name, data: [[...spec.columns], [], targetRow] }]).toBuffer()
  const files = unzipSync(bytes)
  const parsed = parseTripWorkbook(await read(bytes))
  const part = 'xl/worksheets/sheet1.xml'
  files[part] = strToU8(strFromU8(files[part]).replace('</worksheet>', '<drawing xmlns:office="' + office + '" office:id="drawing"/>' + '</worksheet>'))
  const rels = (xml: string) => strToU8('<rel:Relationships xmlns:rel="' + contents + '">' + xml + '</rel:Relationships>')
  files['xl/worksheets/_rels/sheet1.xml.rels'] = rels('<rel:Relationship Type="' + office + '/drawing" Target="/xl/drawings/drawing1.xml" Id="drawing"/>')
  const anchorXml = '<wp:oneCellAnchor><wp:from><wp:col>0</wp:col><wp:row>' + anchor + '</wp:row></wp:from><wp:pic><wp:blipFill><drawing:blip office:embed="image"/></wp:blipFill></wp:pic><wp:clientData/></wp:oneCellAnchor>'
  files['xl/drawings/drawing1.xml'] = strToU8('<wp:wsDr xmlns:wp="' + drawing + '" xmlns:drawing="' + drawingMain + '" xmlns:office="' + office + '">' + anchorXml + (repeat ? anchorXml : '') + '</wp:wsDr>')
  files['xl/drawings/_rels/drawing1.xml.rels'] = rels('<rel:Relationship Id="image" Type="' + office + '/image" Target="' + (external ? 'https://example.invalid/photo.png" TargetMode="External' : '../media/' + name) + '"/>')
  if (!external) files['xl/media/' + name] = photo
  if (unmapped) files['xl/media/image2.png'] = photo
  return { bytes: zipSync(files), parsed }
}

test('drawings map an anchored image to a physical row after a blank row', async () => {
  const { bytes, parsed } = await book()
  assert.throws(() => validateTripWorkbookContainer(bytes), { code: 'media' })
  validateTripWorkbookContainer(bytes, { allowImages: true })
  assert.deepEqual(extractWorkbookImages(bytes, parsed), [{ key: 'hotels', row: 3, mime: 'image/png', bytes: photo }])
})

test('rejects pictures on blank rows, foreign sheets, and unreferenced media', async () => {
  for (const [config, code] of [[{ anchor: 1 }, 'imageRow'], [{ unsupported: true }, 'imageSheet'], [{ unmapped: true }, 'imageUnsupported']] as const) {
    const { bytes, parsed } = await book(config)
    assert.throws(() => extractWorkbookImages(bytes, parsed), error => error instanceof WorkbookPictureError && error.code === code)
  }
})

test('refuses external relationship and more than one receipt per physical expense row', async () => {
  for (const [config, code] of [[{ external: true }, 'imageUnsupported'], [{ repeat: true }, 'imageCount']] as const) {
    const { bytes, parsed } = await book(config)
    assert.throws(() => extractWorkbookImages(bytes, parsed), error => error instanceof WorkbookPictureError && error.code === code)
  }
})

test('rejects workbook coordinates beyond raw allocation limit before handing off to the decoder', async () => {
  const bytes = await write([{ sheet: 'Thành viên', data: [['Tên', 'Số điện thoại'], ['Lan']] }]).toBuffer()
  const files = unzipSync(bytes)
  const path = 'xl/worksheets/sheet1.xml'
  const sheet = strFromU8(files[path])
  files[path] = strToU8(sheet.replace('r="A2"', 'r="A1002"').replace('<row r="2"', '<row r="1002"'))
  assert.notEqual(strFromU8(files[path]), sheet)
  assert.throws(() => validateTripWorkbookContainer(zipSync(files)), { code: 'file' })
})

test('ZIP preflight rejects image formats unavailable on the backend', async () => {
  for (const name of ['image1.gif', 'image1.webp']) {
    const { bytes } = await book({ name })
    assert.throws(() => validateTripWorkbookContainer(bytes, { allowImages: true }), { code: 'media' })
  }
})
