import type { CellValue, Sheet } from 'read-excel-file/browser'
import type { DayPart } from '../../shared/lib/contracts.ts'
import { parseDate } from '../../shared/lib/dates.ts'
import { EXCEL_HEADERS, validateWorkbookContainer } from './itinerary-workbook.ts'

export const MAX_TRIP_WORKBOOK_BYTES = 25 * 1024 * 1024
export const MAX_TRIP_WORKBOOK_ROWS = 1000
const DAY_MS = 86_400_000

export const TRIP_WORKBOOK_SHEETS = {
  activities: { name: 'Lịch trình', columns: EXCEL_HEADERS.vi },
  people: { name: 'Thành viên', columns: ['Tên', 'Số điện thoại'] },
  expenses: { name: 'Chi phí', columns: ['Nội dung', 'Số tiền (VND)', 'Người thanh toán', 'Ngày (YYYY-MM-DD)', 'Ghi chú'] },
  hotels: { name: 'Khách sạn', columns: ['Tên', 'Địa điểm', 'Số điện thoại'] },
  transit: { name: 'Di chuyển', columns: ['Loại (Máy bay/Ô tô)', 'Giờ khởi hành', 'Giờ đến', 'Điểm đón', 'Số điện thoại', 'Ngày (YYYY-MM-DD)', 'Tên', 'Ngày đến (YYYY-MM-DD)'] },
  rentalVehicles: { name: 'Xe thuê', columns: ['Tên', 'Số điện thoại', 'Địa điểm', 'Ngày nhận (YYYY-MM-DD)', 'Ngày trả (YYYY-MM-DD)'] },
  checkIns: { name: 'Check-in', columns: ['Tên', 'Địa điểm', 'Giá (VND)'] },
  foodPlaces: { name: 'Ăn uống', columns: ['Tên', 'Địa điểm', 'Giờ mở cửa (HH:MM)', 'Giờ đóng cửa (HH:MM)', 'Giá (VND)', 'Đã ăn (Có/Không)'] },
} as const

export type SheetKey = keyof typeof TRIP_WORKBOOK_SHEETS
export interface ImportedActivity {
  day: number; date: string | null; dayPart: DayPart; time: string; title: string; location: string; notes: string
}
export interface ImportedPerson { name: string; phone: string }
export interface ImportedExpense { title: string; amount: string; payerName: string; date: string | null; notes: string }

interface ImportedData {
  activities: ImportedActivity
  people: ImportedPerson
  expenses: ImportedExpense
  hotels: { name: string; location: string; phone: string }
  transit: { mode: 'plane' | 'car'; start: string; arrival: string; pickup: string; phone: string; date: string; name: string; arrivalDate: string }
  rentalVehicles: { name: string; phone: string; location: string; pickupDate: string; returnDate: string }
  checkIns: { name: string; location: string; fee: string }
  foodPlaces: { name: string; location: string; opens: string; closes: string; price: string; eaten: 'yes' | 'no' }
}
export interface ImportedRow<T> { row: number; data: T }
type ImportedSheets = { [K in keyof ImportedData]?: ImportedRow<ImportedData[K]>[] }
export interface ImportedWorkbook {
  sheets: ImportedSheets
  sourceSheets: Partial<Record<SheetKey, string>>
}

export type TripWorkbookErrorCode = 'unsupported' | 'duplicate' | 'header' | 'missing' | 'tooManyRows' | 'extraColumn' |
  'day' | 'date' | 'dayMismatch' | 'period' | 'time' | 'title' | 'text' | 'amount' | 'mode' | 'foodHours' | 'eaten'
export class TripWorkbookError extends Error {
  readonly code: TripWorkbookErrorCode
  readonly sheet?: string
  readonly row?: number
  constructor(code: TripWorkbookErrorCode, sheet?: string, row?: number) {
    super(code)
    this.name = 'TripWorkbookError'
    this.code = code
    this.sheet = sheet
    this.row = row
  }
}

export function validateTripWorkbookContainer(bytes: Uint8Array, { allowImages = false } = {}) {
  // Fail closed on drawings/media unless a complete image workflow opts in.
  validateWorkbookContainer(bytes, { maxBytes: MAX_TRIP_WORKBOOK_BYTES, maxRows: MAX_TRIP_WORKBOOK_ROWS + 1, maxColumns: 32, allowImages })
}

export function makeTripWorkbookTemplate(language: 'en' | 'vi') {
  return (Object.keys(TRIP_WORKBOOK_SHEETS) as SheetKey[]).map(key => {
    const spec = TRIP_WORKBOOK_SHEETS[key]
    const english = key === 'activities' && language === 'en'
    return {
      sheet: english ? 'Itinerary' : spec.name,
      data: [(english ? EXCEL_HEADERS.en : spec.columns).map(value => ({ value, fontWeight: 'bold' as const }))],
    }
  })
}

type Cell = CellValue | null | undefined
type CellRow = Sheet['data'][number]
type Fail = (code: TripWorkbookErrorCode) => never
const blank = (cell: Cell) => cell == null || (typeof cell === 'string' && !cell.trim())
const headerMatches = (row: CellRow, labels: readonly string[]) =>
  labels.every((label, index) => typeof row[index] === 'string' && row[index].trim() === label) && row.slice(labels.length).every(blank)
const legacyActivity = [...EXCEL_HEADERS.vi.slice(0, 5), 'Chi tiết', ...EXCEL_HEADERS.vi.slice(5)]

function columnsFor(key: SheetKey, sheet: string, header: CellRow) {
  const columns = key === 'activities' && sheet === 'Itinerary' ? EXCEL_HEADERS.en : TRIP_WORKBOOK_SHEETS[key].columns
  const candidates = key === 'transit' ? [columns, columns.slice(0, 7), columns.slice(0, 6)]
    : key === 'activities' && sheet === 'Lịch trình' ? [columns, legacyActivity] : [columns]
  return candidates.find(candidate => headerMatches(header, candidate))
}

function readText(cell: Cell, max: number, fail: Fail, required = false): string {
  if (blank(cell) && !required) return ''
  const value = typeof cell === 'string' || (typeof cell === 'number' && Number.isFinite(cell)) ? String(cell).trim() : ''
  if (!value || Array.from(value).length > max || value.includes('\0')) fail(required ? 'title' : 'text')
  return value
}

function readDate(cell: Cell, fail: Fail): string {
  if (blank(cell)) return ''
  let value = typeof cell === 'string' ? cell.trim() : ''
  if (cell instanceof Date && Number.isFinite(cell.valueOf()) && cell.valueOf() % DAY_MS === 0) value = cell.toISOString().slice(0, 10)
  if (typeof cell === 'number' && Number.isInteger(cell) && cell >= 1 && cell <= 2_958_465 && cell !== 60) {
    // Excel's 1900 system includes a fictitious leap day at serial 60.
    value = new Date((cell - (cell < 60 ? 25_568 : 25_569)) * DAY_MS).toISOString().slice(0, 10)
  }
  return parseDate(value) ? value : fail('date')
}

function readTime(cell: Cell, fail: Fail, required = false): string {
  if (blank(cell)) return required ? fail('time') : ''
  if (typeof cell === 'string') {
    const value = cell.trim()
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : fail('time')
  }
  let minutes: number | undefined
  if (typeof cell === 'number' && cell >= 0 && cell < 1) {
    const rounded = Math.round(cell * 1440)
    if (rounded < 1440 && Math.abs(cell * 1440 - rounded) < 1e-6) minutes = rounded
  }
  if (cell instanceof Date && Number.isFinite(cell.valueOf()) && !cell.getUTCSeconds() && !cell.getUTCMilliseconds()) minutes = cell.getUTCHours() * 60 + cell.getUTCMinutes()
  if (minutes === undefined) return fail('time')
  return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0')
}

function readAmount(cell: Cell, fail: Fail, allowZero = false): string {
  if (blank(cell)) return allowZero ? '' : fail('amount')
  const raw = typeof cell === 'string' ? cell.trim() : typeof cell === 'number' && Number.isSafeInteger(cell) ? String(cell) : ''
  if (!/^\d{1,30}$/.test(raw)) return fail('amount')
  const normalized = raw.replace(/^0+(?=\d)/, '')
  return normalized === '0' && !allowZero ? fail('amount') : normalized
}

function readActivity(r: CellRow, columns: readonly string[], sheet: string, fail: Fail): ImportedActivity {
  const day = typeof r[0] === 'number' ? r[0] : typeof r[0] === 'string' && /^\d{1,3}$/.test(r[0].trim()) ? Number(r[0].trim()) : 0
  if (!Number.isInteger(day) || day < 1 || day > 366) return fail('day')
  const date = readDate(r[1], fail) || null
  const time = readTime(r[3], fail)
  let dayPart: DayPart
  if (blank(r[2])) dayPart = time < '12:00' ? 'morning' : time < '18:00' ? 'afternoon' : 'evening'
  else {
    const period = typeof r[2] === 'string' ? r[2].trim().toLocaleLowerCase(sheet === 'Itinerary' ? 'en' : 'vi') : ''
    const names = sheet === 'Itinerary' ? ['morning', 'afternoon', 'evening'] : ['sáng', 'chiều', 'tối']
    const index = names.indexOf(period)
    if (index === -1 && !(sheet === 'Itinerary' && period === 'night')) return fail('period')
    dayPart = index === 0 ? 'morning' : index === 1 ? 'afternoon' : 'evening'
  }
  const legacy = columns === legacyActivity
  const location = readText(r[legacy ? 6 : 5], 160, fail)
  const notes = [legacy ? readText(r[5], 2000, fail) : '', readText(r[legacy ? 7 : 6], 2000, fail)].filter(Boolean).join('\n')
  if (Array.from(notes).length > 2000) return fail('text')
  return { day, date, dayPart, time, title: readText(r[4], 160, fail, true), location, notes }
}

type Parser<K extends SheetKey> = (r: CellRow, columns: readonly string[], sheet: string, fail: Fail) => ImportedData[K]
const parsers: { [K in SheetKey]: Parser<K> } = {
  activities: readActivity,
  people: (r, _columns, _sheet, fail) => ({ name: readText(r[0], 120, fail, true), phone: readText(r[1], 40, fail) }),
  expenses: (r, _columns, _sheet, fail) => ({
    title: readText(r[0], 120, fail, true), amount: readAmount(r[1], fail), payerName: readText(r[2], 120, fail, true),
    date: readDate(r[3], fail) || null, notes: readText(r[4], 500, fail),
  }),
  hotels: (r, _columns, _sheet, fail) => ({
    name: readText(r[0], 120, fail, true), location: readText(r[1], 160, fail, true), phone: readText(r[2], 40, fail),
  }),
  transit: (r, _columns, _sheet, fail) => {
    const value = typeof r[0] === 'string' ? r[0].trim() : ''
    const mode = value === 'Máy bay' ? 'plane' : value === 'Ô tô' ? 'car' : fail('mode')
    return {
      mode, start: readTime(r[1], fail, true), arrival: readTime(r[2], fail), pickup: readText(r[3], 160, fail, true),
      phone: readText(r[4], 40, fail), date: readDate(r[5], fail), name: readText(r[6], 120, fail), arrivalDate: readDate(r[7], fail),
    }
  },
  rentalVehicles: (r, _columns, _sheet, fail) => ({
    name: readText(r[0], 120, fail, true), phone: readText(r[1], 40, fail), location: readText(r[2], 160, fail),
    pickupDate: readDate(r[3], fail), returnDate: readDate(r[4], fail),
  }),
  checkIns: (r, _columns, _sheet, fail) => ({
    name: readText(r[0], 160, fail, true), location: readText(r[1], 160, fail), fee: readAmount(r[2], fail, true),
  }),
  foodPlaces: (r, _columns, _sheet, fail) => {
    const opens = readTime(r[2], fail)
    const closes = readTime(r[3], fail)
    if (Boolean(opens) !== Boolean(closes)) return fail('foodHours')
    const status = blank(r[5]) ? '' : typeof r[5] === 'string' ? r[5].trim() : fail('eaten')
    if (status && status !== 'Có' && status !== 'Không') return fail('eaten')
    return { name: readText(r[0], 120, fail, true), location: readText(r[1], 160, fail), opens, closes, price: readAmount(r[4], fail, true), eaten: status === 'Có' ? 'yes' : 'no' }
  },
}

const knownSheets: ReadonlyMap<string, SheetKey> = new Map([
  ...(Object.keys(TRIP_WORKBOOK_SHEETS) as SheetKey[]).map(key => [TRIP_WORKBOOK_SHEETS[key].name, key] as const),
  ['Itinerary', 'activities'],
])

function parseSheet<K extends SheetKey>(key: K, sheet: string, data: Sheet['data']) {
  if (!Array.isArray(data) || !data[0]) throw new TripWorkbookError('header', sheet, 1)
  const columns = columnsFor(key, sheet, data[0])
  if (!columns) throw new TripWorkbookError('header', sheet, 1)
  if (data.length > MAX_TRIP_WORKBOOK_ROWS + 1) throw new TripWorkbookError('tooManyRows', sheet, MAX_TRIP_WORKBOOK_ROWS + 2)
  const next: ImportedRow<ImportedData[K]>[] = []
  data.slice(1).forEach((cells, index) => {
    if (!cells || cells.every(blank)) return
    const row = index + 2
    const fail: Fail = code => { throw new TripWorkbookError(code, sheet, row) }
    if (cells.slice(columns.length).some(cell => !blank(cell))) fail('extraColumn')
    next.push({ row, data: parsers[key](cells, columns, sheet, fail) })
  })
  return next
}

function saveSheet<K extends SheetKey>(workbook: ImportedWorkbook, key: K, sheet: string, data: Sheet['data']) {
  Object.assign(workbook.sheets, { [key]: parseSheet(key, sheet, data) })
  workbook.sourceSheets[key] = sheet
}

export function parseTripWorkbook(workbook: Sheet[]): ImportedWorkbook {
  const result: ImportedWorkbook = { sheets: {}, sourceSheets: {} }
  if (!Array.isArray(workbook)) throw new TripWorkbookError('missing')
  const names = new Set<string>()
  for (const { sheet, data } of workbook) {
    const identity = sheet.toLocaleLowerCase('vi-VN')
    if (names.has(identity)) throw new TripWorkbookError('duplicate', sheet)
    names.add(identity)
    const key = knownSheets.get(sheet)
    if (!key) {
      const used = data.findIndex(row => row?.some(cell => !blank(cell)))
      if (used >= 0) throw new TripWorkbookError('unsupported', sheet, used + 1)
      continue
    }
    if (result.sourceSheets[key]) throw new TripWorkbookError('duplicate', sheet)
    saveSheet(result, key, sheet, data)
  }
  if (!Object.keys(result.sheets).length) throw new TripWorkbookError('missing')

  const dates = new Map<number, string>()
  for (const { row, data } of result.sheets.activities ?? []) {
    if (!data.date) continue
    const previous = dates.get(data.day)
    if (previous && previous !== data.date) throw new TripWorkbookError('dayMismatch', result.sourceSheets.activities, row)
    dates.set(data.day, data.date)
  }
  return result
}
