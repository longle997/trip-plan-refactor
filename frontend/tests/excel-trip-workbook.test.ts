import assert from 'node:assert/strict'
import test from 'node:test'
import read, { type Sheet } from 'read-excel-file/node'
import write from 'write-excel-file/node'
import { unzipSync, zipSync } from 'fflate'
import { EXCEL_HEADERS, ExcelWorkbookError } from '../src/features/excel/itinerary-workbook.ts'
import { makeTripWorkbookTemplate, parseTripWorkbook, TRIP_WORKBOOK_SHEETS, TripWorkbookError, validateTripWorkbookContainer } from '../src/features/excel/trip-workbook.ts'

const make = (key: keyof typeof TRIP_WORKBOOK_SHEETS, rows: Sheet['data'], columns?: string[]): Sheet => {
  const spec = TRIP_WORKBOOK_SHEETS[key]
  return { sheet: spec.name, data: [columns ?? [...spec.columns], ...rows] }
}

const date = '2026-12-30'
const title = 'Ăn sáng'
const breakfast = [1, date, 'Chiều', '', title, 'Đà Lạt', 'Gặp ở cổng']
test('actual Vietnamese template round trips all eight sheets and physical row offsets', async () => {
  const data = makeTripWorkbookTemplate('vi').map(({ sheet, data }) => ({ sheet, data: data.map(row => row.map(item => item.value)) as Sheet['data'] }))
  data[0].data.push(breakfast)
  data[1].data.push(['Lan', '0912345678'])
  data[2].data.push(['Taxi', '9007199254740993', 'Lan', date, 'Ghi chú'])
  data[3].data.push([], ['Khách sạn A', 'Đà Lạt', ''])
  data[4].data.push(['Ô tô', '06:00', '08:00', 'Nhà', '', date, 'Bus', '2026-12-31'])
  data[5].data.push(['Thuê xe', '', 'Đà Lạt', date, date])
  data[6].data.push(['Langbiang', 'Lạc Dương', 0])
  data[7].data.push(['Tư Béo', 'Đà Lạt', 0.5, '22:00', 150000, 'Có'])
  const bytes = await write(data).toBuffer()
  validateTripWorkbookContainer(bytes)
  const result = parseTripWorkbook(await read(bytes))
  assert.deepEqual(Object.values(result.sourceSheets), ['Lịch trình', 'Thành viên', 'Chi phí', 'Khách sạn', 'Di chuyển', 'Xe thuê', 'Check-in', 'Ăn uống'])
  assert.deepEqual(result.sheets.activities, [{ row: 2, data: { day: 1, date, dayPart: 'afternoon', time: '', title, location: 'Đà Lạt', notes: 'Gặp ở cổng' } }])
  assert.equal(result.sheets.people?.[0].data.phone, '0912345678')
  assert.equal(result.sheets.expenses?.[0].data.amount, '9007199254740993')
  assert.equal(result.sheets.hotels?.[0].row, 3)
  assert.deepEqual(result.sheets.transit?.[0].data, { mode: 'car', start: '06:00', arrival: '08:00', pickup: 'Nhà', phone: '', date, name: 'Bus', arrivalDate: '2026-12-31' })
  assert.equal(result.sheets.rentalVehicles?.[0].data.returnDate, date)
  assert.equal(result.sheets.checkIns?.[0].data.fee, '0')
  assert.equal(result.sheets.foodPlaces?.[0].data.opens, '12:00')
  assert.equal(result.sheets.foodPlaces?.[0].data.eaten, 'yes')
})
test('header-only sheets are present and empty; permitted omissions stay absent', () => {
  const result = parseTripWorkbook([make('hotels', []), { sheet: 'Notes', data: [] }])
  assert.deepEqual(result.sheets, { hotels: [] })
  assert.deepEqual(result.sourceSheets, { hotels: 'Khách sạn' })
})
test('accepts English itinerary, Vietnamese legacy detail, and 6/7-column transport', () => {
  const english = parseTripWorkbook([{ sheet: 'Itinerary', data: [[...EXCEL_HEADERS.en], [1, null, 'Evening', '07:00', 'Breakfast']] }])
  assert.equal(english.sheets.activities?.[0].data.dayPart, 'evening')
  const legacyHeaders = [...EXCEL_HEADERS.vi.slice(0,5), 'Chi tiết', ...EXCEL_HEADERS.vi.slice(5)]
  const legacy = make('activities', [[1, 46386, '', '07:00', 'Breakfast', 'Legacy', '', 'Note']], legacyHeaders)
  assert.equal(parseTripWorkbook([legacy]).sheets.activities?.[0].data.notes, 'Legacy\nNote')
  for (const length of [6, 7]) {
    const transit = make('transit', [['Ô tô', '06:00', '08:00', 'Nhà', '', date]], [...TRIP_WORKBOOK_SHEETS.transit.columns].slice(0, length))
    assert.equal(parseTripWorkbook([transit]).sheets.transit?.[0].data.arrivalDate, '')
  }
})
const rejects = (code: string, sheet: string | undefined, row: number | undefined, work: () => unknown) =>
  assert.throws(work, error => error instanceof TripWorkbookError && error.code === code && error.sheet === sheet && error.row === row)
test('reports precise failures and never silently skips data in unknown sheets', () => {
  rejects('unsupported', 'Unknown', 2, () => parseTripWorkbook([{ sheet: 'Unknown', data: [[], ['data']] }]))
  rejects('missing', undefined, undefined, () => parseTripWorkbook([{ sheet: 'Unknown', data: [] }]))
  rejects('duplicate', 'Khách sạn', undefined, () => parseTripWorkbook([make('hotels', []), make('hotels', [])]))
  rejects('duplicate', 'Itinerary', undefined, () => parseTripWorkbook([make('activities', []), { sheet: 'Itinerary', data: [[...EXCEL_HEADERS.en]] }]))
  rejects('header', 'Khách sạn', 1, () => parseTripWorkbook([make('hotels', [], ['Tên'])]))
  rejects('extraColumn', 'Khách sạn', 3, () => parseTripWorkbook([make('hotels', [[], ['A','B','C','D']])]))
  rejects('foodHours', 'Ăn uống', 2, () => parseTripWorkbook([make('foodPlaces', [['A','B','09:00']])]))
  rejects('amount', 'Chi phí', 2, () => parseTripWorkbook([make('expenses', [['A', 9007199254740992, 'Lan']])]))
  rejects('amount', 'Chi phí', 2, () => parseTripWorkbook([make('expenses', [['A', '1.5', 'Lan']])]))
  rejects('dayMismatch', 'Lịch trình', 3, () => parseTripWorkbook([make('activities', [breakfast, [1, '2026-12-31', '', '', 'B']])]))
  rejects('tooManyRows', 'Thành viên', 1002, () => parseTripWorkbook([make('people', Array.from({length:1001}, () => ['Lan']))]))
})

test('full text-only preflight refuses media and uncached formulas', async () => {
  const bare = await write(makeTripWorkbookTemplate('vi')).toBuffer()
  const files = unzipSync(bare)
  files['xl/media/image1.png'] = Uint8Array.of(1, 2, 3)
  assert.throws(() => validateTripWorkbookContainer(zipSync(files)), error => error instanceof ExcelWorkbookError && error.code === 'media')
  const withFormula = await write([{ sheet: 'Thành viên', data: [['Tên', 'Số điện thoại'], [{ type: 'Formula', value: '1+1' }]] }]).toBuffer()
  assert.throws(() => validateTripWorkbookContainer(withFormula), error => error instanceof ExcelWorkbookError && error.code === 'formula')
})
