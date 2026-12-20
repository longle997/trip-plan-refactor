import assert from 'node:assert/strict'
import test from 'node:test'
import read, { type Sheet } from 'read-excel-file/node'
import write from 'write-excel-file/node'
import { EXCEL_HEADERS, ExcelWorkbookError, makeImportPayload, makeImportPreview, makeItineraryTemplate, parseItineraryWorkbook, validateWorkbookContainer } from '../src/features/excel/itinerary-workbook.ts'

const days = [{ date: '2027-02-12' }, { date: '2027-02-13' }, { date: '2027-02-14' }, { date: '2027-02-15' }]
const row = [1, days[0].date, 'Sáng', '08:15', 'Cà phê', 'Đà Lạt', 'Gặp ở cổng']
const rejects = (code: string, work: () => unknown) => assert.throws(work, error => error instanceof ExcelWorkbookError && error.code === code)
const sheet = (data: Sheet['data'] = [row]) => ({ sheet: 'Lịch trình', data: [[...EXCEL_HEADERS.vi], ...data] })

test('real XLSX template and data round trip, preserving order and supplied dates only', async () => {
  const blank = await write(makeItineraryTemplate('vi')).toBuffer()
  validateWorkbookContainer(blank)
  assert.deepEqual((await read(blank))[0].data, [[...EXCEL_HEADERS.vi]])
  const english = await write(makeItineraryTemplate('en')).toBuffer()
  assert.deepEqual((await read(english))[0].data, [[...EXCEL_HEADERS.en]])
  const englishActivities = await write([{
    sheet: 'Itinerary',
    data: [[...EXCEL_HEADERS.en], [1, days[0].date, 'Morning', '08:15', 'Morning coffee', null, null]],
  }]).toBuffer()
  assert.equal(parseItineraryWorkbook(await read(englishActivities), days)[0].activities[0].title, 'Morning coffee')
  const bytes = await write([sheet([row, [4, days[3].date, 'Chiều', '14:00', 'Lên xe', '', '']])]).toBuffer()
  validateWorkbookContainer(bytes)
  assert.deepEqual(parseItineraryWorkbook(await read(bytes), days), [
    { date: days[0].date, activities: [{ title: 'Cà phê', time: '08:15', location: 'Đà Lạt', notes: 'Gặp ở cổng' }] },
    { date: days[3].date, activities: [{ title: 'Lên xe', time: '14:00', location: '', notes: '' }] },
  ])
})

test('rejects data in unsupported sheets but accepts blank original template tabs', () => {
  const emptyTemplate = { sheet: 'Thành viên', data: [['Tên', 'Số điện thoại'], ['', '']] }
  assert.equal(parseItineraryWorkbook([sheet(), emptyTemplate], days).length, 1)
  rejects('unsupported', () => parseItineraryWorkbook([sheet(), { ...emptyTemplate, data: [...emptyTemplate.data, ['Member', '123']] }], days))
  rejects('unsupported', () => parseItineraryWorkbook([sheet(), { sheet: 'Custom', data: [['Data']] }], days))
})

test('rejects malformed headers, nonempty extra columns, invalid dates or clocks, and title gaps', () => {
  rejects('header', () => parseItineraryWorkbook([{ sheet: 'Lịch trình', data: [['Old layout']] }], days))
  rejects('extraColumn', () => parseItineraryWorkbook([sheet([[...row, 'extra']])], days))
  rejects('date', () => parseItineraryWorkbook([sheet([[1, '2027-02-30', ...row.slice(2)]])], days))
  rejects('dayMismatch', () => parseItineraryWorkbook([sheet([[2, days[0].date, ...row.slice(2)]])], days))
  rejects('time', () => parseItineraryWorkbook([sheet([[...row.slice(0, 3), '08:15:42', ...row.slice(4)]])], days))
  rejects('title', () => parseItineraryWorkbook([sheet([[...row.slice(0, 4), '', ...row.slice(5)]])], days))
  rejects('period', () => parseItineraryWorkbook([sheet([[...row.slice(0, 3), '', ...row.slice(4)]])], days))
  rejects('period', () => parseItineraryWorkbook([sheet([[...row.slice(0, 3), '18:00', ...row.slice(4)]])], days))
})

test('accepts actual Excel date cells and whole-minute times, but caps row count', () => {
  const data = [[1, new Date(days[0].date + 'T00:00:00Z'), '', (8 * 60 + 15) / 1440, 'Cà phê', null, null]]
  assert.equal(parseItineraryWorkbook([sheet(data)], days)[0].activities[0].time, '08:15')
  rejects('tooManyRows', () => parseItineraryWorkbook([sheet(Array.from({ length: 1001 }, () => row))], days))
  rejects('empty', () => parseItineraryWorkbook([sheet([])], days))
})

test('rejects invalid workbook container before expensive XLSX parsing', () => {
  rejects('file', () => validateWorkbookContainer(Uint8Array.of(1, 2, 3)))
})

test('refuses workbooks whose unsupported sheet could hide an uncached formula', async () => {
  const bytes = await write([sheet(), { sheet: 'Chi phí', data: [[{ type: 'Formula', value: '1+1' }]] }]).toBuffer()
  rejects('formula', () => validateWorkbookContainer(bytes))
})


test('Replace sends exactly the activity IDs shown in preview, while Append omits them', () => {
  const activity = { title: 'Fixed preview', time: '', location: '', notes: '' }
  const first = { date: days[0].date, activities: [{ ...activity, id: 'already-shown' }] }
  const second = { date: days[1].date, activities: [] }
  const imported = [{ date: first.date, activities: [activity] }, { date: second.date, activities: [activity] }]
  const preview = makeImportPreview(imported, [first, second])
  first.activities.push({ ...activity, id: 'created-after-preview' })
  assert.deepEqual(makeImportPayload('append', preview, 8), { mode: 'append', days: imported })
  assert.equal(makeImportPayload('replace', preview, 8).expectedRevision, 8)
  assert.deepEqual(makeImportPayload('replace', preview, 8).days, [
    { ...imported[0], expectedActivityIds: ['already-shown'] },
    { ...imported[1], expectedActivityIds: [] },
  ])
})

test('undated itinerary days retain their ordinal but cannot receive date-keyed rows', () => {
  const mixed = [{ date: null }, { date: '2027-02-13' }]
  rejects('day', () => parseItineraryWorkbook([sheet()], mixed))
  const dated = [2, mixed[1].date, ...row.slice(2)]
  assert.deepEqual(parseItineraryWorkbook([sheet([dated])], mixed).map(day => day.date), ['2027-02-13'])
})
