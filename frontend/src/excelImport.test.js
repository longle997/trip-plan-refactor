import { test } from 'node:test'
import assert from 'node:assert/strict'
import writeExcelFile from 'write-excel-file/node'
import readExcelFile from 'read-excel-file/node'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { applyTripData, parseWorkbook, previewLines, replaceTripData, sheets, templateSheets } from './excelImport.js'
import { listMappedPictures, imageCounts } from './excelDrawings.js'

const png = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'))
const row = values => values.map(value => ({ value }))
const populated = () => {
  const workbook = templateSheets()
  workbook[0].data.push(row([1, '2026-12-30', 'Sáng', '07:30', 'Ăn sáng', 'Đà Lạt', '']))
  workbook[1].data.push(row(['Lan', '0912345678']))
  workbook[2].data.push(row(['Ăn sáng', 100000, 'Lan', '2026-12-30', '']))
  workbook[3].data.push(row(['Khách sạn', 'Đà Lạt', '']))
  workbook[4].data.push(row(['Ô tô', '06:00', '08:00', 'Nhà', '', '2026-12-30']))
  workbook[5].data.push(row(['Thuê xe', '', 'Đà Lạt', '2026-12-30', '2026-12-31']))
  return workbook
}
const read = async input => parseWorkbook(await readExcelFile(await writeExcelFile(input).toBuffer()))

test('generated workbook round trips and replaces the five trip sections', async () => {
  const parsed = await read(populated())
  const old = { title: 'Trip', sectionOrder: ['itinerary'], days: [{ id: 'old', activities: [{ id: 'a' }] }], people: [{ id: 'p' }], expenses: [], hotels: [{ id: 'h', photos: [{}] }], votes: { user: 'h' }, transit: [], rentalVehicles: [], customSections: [{ id: 'custom' }] }
  let n = 0
  const result = replaceTripData(old, parsed, () => `id${++n}`)
  assert.equal(result.days[0].date, '2026-12-30')
  assert.equal(result.days[0].activities[0].part, 'Morning')
  assert.equal(result.people[0].phone, '0912345678')
  assert.equal(result.expenses[0].amount, 100000)
  assert.equal(result.transit[0].mode, 'Car')
  assert.equal(result.rentalVehicles[0].name, 'Thuê xe')
  assert.deepEqual(result.votes, {})
  assert.deepEqual(result.hotels[0].photos, [])
  assert.equal(old.days[0].id, 'old')
  assert.deepEqual(result.customSections, old.customSections)
})

test('invalid rows, conflicting dates, duplicates, and unknown-only workbooks fail', async () => {
  const book = populated()
  book[2].data[1][1].value = -1
  await assert.rejects(async () => parseWorkbook(await readExcelFile(await writeExcelFile(book).toBuffer())), /Chi phí, dòng 2/)
  const invalid = await readExcelFile(await writeExcelFile(populated()).toBuffer())
  invalid[0].data.push([1, '2026-12-31', 'Tối', '20:00', 'Dinner'])
  assert.throws(() => parseWorkbook(invalid), /không khớp/)
  invalid.push(invalid[0])
  assert.throws(() => parseWorkbook(invalid), /xuất hiện nhiều lần/)
  assert.throws(() => parseWorkbook([]), /ít nhất một trang tính/)
  assert.throws(() => parseWorkbook([{ sheet: 'Ghi chú', data: [['x']] }]), /ít nhất một trang tính/)
})

test('Excel time cells and blank periods are interpreted correctly', async () => {
  const book = populated()
  book[0].data[1][2] = { value: '' }
  book[0].data[1][3] = { value: 0.8, format: 'hh:mm' }
  book[4].data[1][1] = { value: 0.25, format: 'hh:mm' }
  const parsed = await read(book)
  assert.equal(parsed.activities[0].time, '19:12')
  assert.equal(parsed.activities[0].part, 'Night')
  assert.equal(parsed.transit[0].start, '06:00')
})

test('transport name imports from new and legacy templates', async () => {
  const book = populated()
  book[4].data[1].push({ value: 'Airport shuttle' })
  assert.equal((await read(book)).transit[0].name, 'Airport shuttle')
  const legacy = populated()
  legacy[4].data[0].pop()
  assert.equal((await read(legacy)).transit[0].name, '')
})

test('arrival date imports from the new template while both older templates remain supported', async () => {
  const book = populated()
  book[4].data[1][7] = { value: '2026-12-31' }
  const parsed = await read(book)
  assert.equal(parsed.transit[0].arrivalDate, '2026-12-31')
  assert.equal(replaceTripData({ sectionOrder: [] }, parsed, () => 'id').transit[0].arrivalDate, '2026-12-31')
  for (const count of [6, 7]) {
    const legacy = populated()
    legacy[4].data[0] = legacy[4].data[0].slice(0, count)
    assert.equal((await read(legacy)).transit[0].arrivalDate, '')
  }
  book[4].data[1][7] = { value: '2026-02-30' }
  await assert.rejects(() => read(book), /Di chuyển, dòng 2/)
})

test('template lists eight sheets and optional sheets skip missing groups', async () => {
  assert.deepEqual(sheets.map(sheet => sheet.name), ['Lịch trình', 'Thành viên', 'Chi phí', 'Khách sạn', 'Di chuyển', 'Xe thuê', 'Check-in', 'Ăn uống'])
  const onlyPlan = templateSheets().slice(0, 1)
  onlyPlan[0].data.push(row([1, '2026-12-30', 'Sáng', '07:30', 'Ăn sáng', '', '']))
  const parsed = await read(onlyPlan)
  assert.equal(parsed.activities.length, 1)
  assert.equal('people' in parsed, false)
  const old = { days: [{ id: 'old', date: '2026-01-01', activities: [{ id: 'a', name: 'Keep' }] }], people: [{ id: 'p', name: 'Lan' }], checkIns: [{ id: 'c', place: 'Langbiang' }], votes: { u: 'h' }, hotels: [{ id: 'h', photos: [{ id: 'ph' }] }] }
  const replaced = applyTripData(old, parsed, { mode: 'replace', id: () => 'n' })
  assert.equal(replaced.days[0].activities[0].name, 'Ăn sáng')
  assert.equal(replaced.people[0].name, 'Lan')
  assert.equal(replaced.checkIns[0].place, 'Langbiang')
  assert.equal(replaced.hotels[0].id, 'h')
  assert.deepEqual(replaced.votes, { u: 'h' })
})

test('append concatenates days and rows; empty present sheets no-op on append and clear on replace', async () => {
  const ids = (() => { let n = 0; return () => `id${++n}` })()
  const trip = { days: [{ id: 'd1', date: '2026-12-29', activities: [{ id: 'a1' }] }, { id: 'd2', date: '', activities: [] }], people: [{ id: 'p1', name: 'A' }], expenses: [{ id: 'e1', amount: 1, bill: { id: 'b' } }], hotels: [{ id: 'h1', photos: [{ id: 'ph' }] }], votes: { u: 'h1' }, foodPlaces: [{ id: 'f1', photos: [{ id: 'm' }] }] }
  const appended = applyTripData(trip, { activities: [{ day: 1, date: '2026-12-31', part: 'Morning', time: '08:00', name: 'New', detail: '', location: '', note: '' }, { day: 2, date: '2027-01-01', part: 'Night', time: '19:00', name: 'Later', detail: '', location: '', note: '' }], expenses: [{ name: 'Taxi', amount: 2, payer: 'A', date: '', notes: '' }] }, { mode: 'append', id: ids })
  assert.equal(appended.days.length, 4)
  assert.equal(appended.days[0].id, 'd1')
  assert.equal(appended.days[2].date, '2026-12-31')
  assert.equal(appended.days[3].activities[0].name, 'Later')
  assert.equal(appended.expenses.length, 2)
  assert.equal(appended.expenses[0].bill.id, 'b')
  const emptyHotel = applyTripData(trip, { hotels: [] }, { mode: 'replace', id: ids })
  assert.deepEqual(emptyHotel.hotels, [])
  assert.deepEqual(emptyHotel.votes, {})
  const appendEmptyHotel = applyTripData(trip, { hotels: [], expenses: [{ name: 'Taxi', amount: 3, payer: 'A', date: '', notes: '' }] }, { mode: 'append', id: ids })
  assert.equal(appendEmptyHotel.hotels[0].id, 'h1')
  assert.deepEqual(appendEmptyHotel.votes, trip.votes)
  assert.throws(() => applyTripData(trip, { hotels: [] }, { mode: 'append' }), /chưa có dữ liệu/)
})

test('favourite sheets parse and settlement blocks people or expense replace only', async () => {
  const book = templateSheets()
  book[6].data.push(row(['Langbiang', 'Lạc Dương', 50000]))
  book[7].data.push(row(['Tư Béo', 'Đà Lạt', '10:00', '22:00', 150000, 'Có']))
  const parsed = await read(book)
  assert.equal(parsed.checkIns[0].place, 'Langbiang')
  assert.equal(parsed.checkIns[0].fee, '50000')
  assert.equal(parsed.foodPlaces[0].hours, '10:00 – 22:00')
  assert.equal(parsed.foodPlaces[0].eaten, true)
  const trip = { settlement: { version: 1 }, people: [{ id: 'p' }], expenses: [{ id: 'e', amount: 1 }], days: [], sectionOrder: [] }
  assert.throws(() => applyTripData(trip, { people: [{ name: 'X', phone: '' }] }, { mode: 'append' }), /Thành viên/)
  assert.throws(() => applyTripData(trip, { expenses: [{ name: 'Y', amount: 2, payer: 'X', date: '', notes: '' }] }, { mode: 'replace' }), /Chi phí/)
  const added = applyTripData(trip, { expenses: [{ name: 'Y', amount: 2, payer: 'X', date: '', notes: '' }] }, { mode: 'append', id: () => 'n' })
  assert.equal(added.expenses.length, 2)
  assert.equal(added.settlement.version, 1)
  const restored = applyTripData({ sectionOrder: ['itinerary'] }, { checkIns: [{ place: 'A', location: '', fee: '' }] }, { mode: 'replace', id: () => 'f' })
  assert.ok(restored.sectionOrder.includes('favourite'))
})

test('preview lists missing, replace, append, and image counts', () => {
  const imported = { activities: [{ day: 1 }], hotels: [], foodPlaces: [{ name: 'A' }] }
  assert.match(previewLines(imported, 'replace', { foodPlaces: 2 }).join('\n'), /Lịch trình: Thay thế 1 dòng/)
  assert.match(previewLines(imported, 'replace', { foodPlaces: 2 }).join('\n'), /Khách sạn: 0 dòng — sẽ xóa/)
  assert.match(previewLines(imported, 'replace', { foodPlaces: 2 }).join('\n'), /Ăn uống: Thay thế 1 dòng · 2 ảnh/)
  assert.match(previewLines(imported, 'replace').join('\n'), /Thành viên: Không có trong tệp — giữ nguyên/)
  assert.match(previewLines(imported, 'append').join('\n'), /Khách sạn: 0 dòng — giữ nguyên/)
})

function drawingZip(sheetName, anchors, { absolute = false, prefixed = false } = {}) {
  const sheetTarget = absolute ? '/xl/worksheets/sheet1.xml' : 'worksheets/sheet1.xml'
  const drawingTarget = absolute ? '/xl/drawings/drawing1.xml' : '../drawings/drawing1.xml'
  const imageTarget = index => (absolute ? `/xl/media/image${index}.png` : `../media/image${index}.png`)
  const workbookXml = prefixed
    ? `<?xml version="1.0"?><x:workbook xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><x:sheets><x:sheet name="${sheetName}" sheetId="1" r:id="rId1"/></x:sheets></x:workbook>`
    : `<?xml version="1.0"?><workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${sheetName}" sheetId="1" r:id="rId1"/></sheets></workbook>`
  const files = {
    'xl/workbook.xml': Buffer.from(workbookXml),
    'xl/_rels/workbook.xml.rels': Buffer.from(`<Relationships><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="${sheetTarget}"/></Relationships>`),
    'xl/worksheets/sheet1.xml': Buffer.from('<worksheet/>'),
    'xl/worksheets/_rels/sheet1.xml.rels': Buffer.from(`<Relationships><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="${drawingTarget}"/></Relationships>`),
    'xl/drawings/drawing1.xml': Buffer.from(`<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${anchors.map((row, i) => `<xdr:oneCellAnchor><xdr:from><xdr:col>4</xdr:col><xdr:row>${row}</xdr:row></xdr:from><a:blip r:embed="rId${i + 1}"/></xdr:oneCellAnchor>`).join('')}</xdr:wsDr>`),
    'xl/drawings/_rels/drawing1.xml.rels': Buffer.from(`<Relationships>${anchors.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${imageTarget(i + 1)}"/>`).join('')}</Relationships>`),
  }
  anchors.forEach((_, i) => { files[`xl/media/image${i + 1}.png`] = png })
  return zipSync(files)
}

test('Lịch trình template omits Chi tiết, ignores legacy Chi tiết, and does not cap itinerary notes', async () => {
  assert.deepEqual(sheets.find(sheet => sheet.key === 'activities').columns, [
    'Ngày số', 'Ngày (YYYY-MM-DD)', 'Buổi (Sáng/Chiều/Tối)', 'Giờ bắt đầu', 'Hoạt động', 'Địa điểm', 'Ghi chú',
  ])
  const book = templateSheets()
  book[0].data.push(row([1, '2026-12-30', 'Sáng', '07:30', 'Ăn sáng', 'Đà Lạt', 'n'.repeat(501)]))
  const parsed = await read(book)
  assert.equal(parsed.activities[0].location, 'Đà Lạt')
  assert.equal(parsed.activities[0].note.length, 501)
  assert.equal(parsed.activities[0].detail, '')

  const legacy = templateSheets()
  legacy[0].data[0] = row(['Ngày số', 'Ngày (YYYY-MM-DD)', 'Buổi (Sáng/Chiều/Tối)', 'Giờ bắt đầu', 'Hoạt động', 'Chi tiết', 'Địa điểm', 'Ghi chú'])
  legacy[0].data.push(row([1, '2026-12-30', 'Sáng', '07:30', 'Ăn sáng', 'BỎ CỘT NÀY', 'Hội An', 'Ghi']))
  const old = await read(legacy)
  assert.equal(old.activities[0].name, 'Ăn sáng')
  assert.equal(old.activities[0].location, 'Hội An')
  assert.equal(old.activities[0].note, 'Ghi')
  assert.equal(old.activities[0].detail, '')

  const expenses = templateSheets()
  expenses[2].data.push(row(['Taxi', 1, 'Lan', '2026-12-30', 'y'.repeat(501)]))
  await assert.rejects(() => read(expenses), /Ghi chú tối đa 500/)
})

test('drawings map to food, hotel, and expense rows and ignore other sheets', () => {
  const food = listMappedPictures(drawingZip('Ăn uống', [1, 1]), { foodPlaces: [{}, {}] })
  assert.equal(food.foodPlaces[0].length, 2)
  assert.equal(imageCounts(food).foodPlaces, 2)
  const applied = applyTripData({ foodPlaces: [] }, { foodPlaces: [{ name: 'A', location: '', hours: '', priceText: '', eaten: false }, { name: 'B', location: '', hours: '', priceText: '', eaten: false }] }, {
    mode: 'replace', id: () => 'x', pictures: { foodPlaces: { 0: [{ id: 'p1' }, { id: 'p2' }] } },
  })
  assert.deepEqual(applied.foodPlaces[0].photos.map(photo => photo.id), ['p1', 'p2'])
  const hotel = listMappedPictures(drawingZip('Khách sạn', [1]), { hotels: [{}] })
  assert.equal(hotel.hotels[0].length, 1)
  const bill = listMappedPictures(drawingZip('Chi phí', [1]), { expenses: [{}] })
  assert.equal(bill.expenses[0].length, 1)
  const billed = applyTripData({ expenses: [] }, { expenses: [{ name: 'Ăn', amount: 1, payer: 'A', date: '', notes: '' }] }, { mode: 'replace', id: () => 'e', pictures: { expenses: { 0: [{ id: 'bill' }] } } })
  assert.equal(billed.expenses[0].bill.id, 'bill')
  assert.throws(() => listMappedPictures(drawingZip('Chi phí', [1, 1]), { expenses: [{}] }), /chỉ một ảnh hóa đơn/)
  const ignored = listMappedPictures(drawingZip('Check-in', [1]), { checkIns: [{}] })
  assert.deepEqual(ignored.hotels, {})
  const header = listMappedPictures(drawingZip('Ăn uống', [0, 9]), { foodPlaces: [{}] })
  assert.equal(Object.keys(header.foodPlaces).length, 0)
})

test('LibreOffice absolute drawing targets map to food rows', () => {
  const food = listMappedPictures(drawingZip('Ăn uống', [1, 2], { absolute: true, prefixed: true }), { foodPlaces: [{}, {}] })
  assert.equal(imageCounts(food).foodPlaces, 2)
  assert.equal(food.foodPlaces[0].length, 1)
  assert.equal(food.foodPlaces[1].length, 1)
})

test('synthetic workbook maps 10 LibreOffice-style drawings across 37 food rows', async () => {
  const food = templateSheets().find(sheet => sheet.sheet === 'Ăn uống')
  for (let index = 1; index <= 37; index++) food.data.push(row([`Quán thử ${index}`, '', '', '', 0, 'Không']))
  const workbook = unzipSync(await writeExcelFile([food]).toBuffer())
  const drawings = unzipSync(drawingZip('Ăn uống', Array.from({ length: 10 }, (_, index) => index + 1), {
    absolute: true, prefixed: true,
  }))
  for (const [path, content] of Object.entries(drawings)) {
    if (path.startsWith('xl/drawings/') || path.startsWith('xl/media/') || path === 'xl/worksheets/_rels/sheet1.xml.rels') {
      workbook[path] = content
    }
  }
  const sheetPath = 'xl/worksheets/sheet1.xml'
  workbook[sheetPath] = strToU8(strFromU8(workbook[sheetPath]).replace('</worksheet>',
    '<drawing xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId1"/></worksheet>'))
  workbook['[Content_Types].xml'] = strToU8(strFromU8(workbook['[Content_Types].xml']).replace('</Types>',
    '<Default Extension="png" ContentType="image/png"/><Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>'))
  const bytes = zipSync(workbook)
  const imported = parseWorkbook(await readExcelFile(bytes))
  const mapped = listMappedPictures(bytes, imported)
  assert.equal(imported.foodPlaces.length, 37)
  assert.equal(imageCounts(mapped).foodPlaces, 10)
  assert.equal(imageCounts(mapped).hotels, 0)
  assert.equal(imageCounts(mapped).expenses, 0)
  assert.equal(mapped.foodPlaces[0].length, 1)
})
