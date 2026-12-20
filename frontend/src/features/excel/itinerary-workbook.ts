import { inflateSync } from 'fflate'
import type { CellValue, Sheet } from 'read-excel-file/browser'
import type { ActivityDraft, TripDay } from '../../shared/lib/contracts.ts'
import { parseDate } from '../../shared/lib/dates.ts'
import { decodeWorkbookXml, limitWorksheetAddresses } from './workbook-xml.ts'

export const MAX_WORKBOOK_BYTES = 5 * 1024 * 1024
export const MAX_ACTIVITY_ROWS = 1000
const MAX_UNPACKED_BYTES = 32 * 1024 * 1024

export const EXCEL_HEADERS = {
  vi: ['Ngày số', 'Ngày (YYYY-MM-DD)', 'Buổi (Sáng/Chiều/Tối)', 'Giờ bắt đầu', 'Hoạt động', 'Địa điểm', 'Ghi chú'],
  en: ['Day number', 'Date (YYYY-MM-DD)', 'Period (Morning/Afternoon/Evening)', 'Start time', 'Activity', 'Location', 'Notes'],
} as const
const itinerarySheets = { 'Lịch trình': 'vi', Itinerary: 'en' } as const
type TemplateLanguage = keyof typeof EXCEL_HEADERS

// Only an exact, header-only template is safe to disregard in unsupported tabs.
const pendingSheets: ReadonlyMap<string, readonly string[]> = new Map([
  ['Thành viên', ['Tên', 'Số điện thoại']],
  ['Chi phí', ['Nội dung', 'Số tiền (VND)', 'Người thanh toán', 'Ngày (YYYY-MM-DD)', 'Ghi chú']],
  ['Khách sạn', ['Tên', 'Địa điểm', 'Số điện thoại']],
  ['Di chuyển', ['Loại (Máy bay/Ô tô)', 'Giờ khởi hành', 'Giờ đến', 'Điểm đón', 'Số điện thoại', 'Ngày (YYYY-MM-DD)', 'Tên', 'Ngày đến (YYYY-MM-DD)']],
  ['Xe thuê', ['Tên', 'Số điện thoại', 'Địa điểm', 'Ngày nhận (YYYY-MM-DD)', 'Ngày trả (YYYY-MM-DD)']],
  ['Check-in', ['Tên', 'Địa điểm', 'Giá (VND)']],
  ['Ăn uống', ['Tên', 'Địa điểm', 'Giờ mở cửa (HH:MM)', 'Giờ đóng cửa (HH:MM)', 'Giá (VND)', 'Đã ăn (Có/Không)']],
])

export type WorkbookErrorCode =
  | 'file' | 'media' | 'formula' | 'unsupported' | 'duplicate' | 'header' | 'missing' | 'empty' | 'tooManyRows'
  | 'extraColumn' | 'day' | 'date' | 'dayMismatch' | 'period' | 'time' | 'title' | 'text'
export class ExcelWorkbookError extends Error {
  readonly code: WorkbookErrorCode
  readonly sheet?: string
  readonly row?: number
  constructor(code: WorkbookErrorCode, sheet?: string, row?: number) {
    super(code)
    this.name = 'ExcelWorkbookError'
    this.code = code
    this.sheet = sheet
    this.row = row
  }
}

export interface ImportedDay {
  date: string
  activities: ActivityDraft[]
}

export type ImportMode = 'append' | 'replace'
export interface PreviewDay extends ImportedDay {
  expectedActivityIds: string[]
}

export function makeImportPreview(imported: ImportedDay[], loadedDays: readonly Pick<TripDay, "date" | "activities">[]): PreviewDay[] {
  const loaded = new Map(loadedDays.map(day => [day.date, day.activities.map(activity => activity.id)]))
  return imported.map(day => ({ ...day, expectedActivityIds: loaded.get(day.date) ?? [] }))
}

export function makeImportPayload(mode: ImportMode, preview: PreviewDay[], revision: number) {
  if (mode === 'replace') return { mode, expectedRevision: revision, days: preview }
  return { mode, days: preview.map(({ date, activities }) => ({ date, activities })) }
}

export function makeItineraryTemplate(language: TemplateLanguage) {
  return [{
    sheet: language === 'vi' ? 'Lịch trình' : 'Itinerary',
    data: [EXCEL_HEADERS[language].map(value => ({ value, fontWeight: 'bold' as const }))],
  }]
}

// XLSX is a ZIP. Apply a central-directory size/member preflight before passing
// bytes to the XLSX dependency, and refuse unsupported embedded media.
export function validateWorkbookContainer(bytes: Uint8Array, options: {
  maxBytes?: number; allowImages?: boolean; maxRows?: number; maxColumns?: number
} = {}): void {
  const badContainer = () => new ExcelWorkbookError('file')
  if (bytes.length < 22 || bytes.length > (options.maxBytes ?? MAX_WORKBOOK_BYTES)) throw badContainer()
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const u16 = (at: number) => view.getUint16(at, true)
  const u32 = (at: number) => view.getUint32(at, true)
  let end = bytes.length - 22
  for (; end >= Math.max(0, bytes.length - 65557); end--) {
    if (u32(end) === 0x06054b50 && end + 22 + u16(end + 20) === bytes.length) break
  }
  if (end < Math.max(0, bytes.length - 65557) || u16(end + 4) || u16(end + 6)) throw badContainer()
  const count = u16(end + 10)
  let position = u32(end + 16)
  if (!count || count > 256 || count !== u16(end + 8) || position + u32(end + 12) !== end) throw badContainer()
  let expanded = 0
  let hasWorkbook = false
  const members = new Set<string>()
  for (let i = 0; i < count; i++) {
    if (position + 46 > end || u32(position) !== 0x02014b50) throw badContainer()
    const flags = u16(position + 8)
    const compression = u16(position + 10)
    const local = u32(position + 42)
    const compressed = u32(position + 20)
    const nameLength = u16(position + 28)
    const next = position + 46 + nameLength + u16(position + 30) + u16(position + 32)
    if (next > end || local + 30 > position || u32(local) !== 0x04034b50 ||
        local + 30 + u16(local + 26) + u16(local + 28) + compressed > position ||
        flags & 1 || ![0, 8].includes(compression)) throw badContainer()
    const unpacked = u32(position + 24)
    expanded += unpacked
    if (expanded > MAX_UNPACKED_BYTES) throw badContainer()
    const member = new TextDecoder().decode(bytes.subarray(position + 46, position + 46 + nameLength)).toLowerCase()
    if (!member || members.has(member)) throw badContainer()
    members.add(member)
    if (member === 'xl/workbook.xml') hasWorkbook = true
    if (/^xl\/(drawings|media|embeddings|charts)\//.test(member) && !(member.endsWith('/') && unpacked === 0)) {
      const supportedPart = /^xl\/drawings\/(?:[a-z0-9_.-]+\.xml|_rels\/[a-z0-9_.-]+\.xml\.rels)$/.test(member)
        || /^xl\/media\/[a-z0-9_.-]+\.(?:png|jpe?g)$/.test(member)
      if (!options.allowImages || !supportedPart) throw new ExcelWorkbookError('media')
    }
    if (/^xl\/worksheets\/[^/]+\.xml$/.test(member)) {
      // The cell reader omits formula/error cells with no cached value.
      // Detect these in raw sheet XML before treating unsupported tabs as blank.
      const start = local + 30 + u16(local + 26) + u16(local + 28)
      const raw = bytes.subarray(start, start + compressed)
      let xmlBytes: Uint8Array
      try { xmlBytes = compression === 0 ? raw : inflateSync(raw, { out: new Uint8Array(unpacked) }) }
      catch { throw badContainer() }
      if (xmlBytes.length !== unpacked) throw badContainer()
      let xml: string
      try {
        xml = decodeWorkbookXml(xmlBytes)
        if (options.maxRows && options.maxColumns) limitWorksheetAddresses(xml, options.maxRows, options.maxColumns)
      } catch { throw badContainer() }
      const markup = xml.replace(/<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>/g, '')
      if (/<(?:[\w.-]+:)?f(?=[\s/>])|<(?:[\w.-]+:)?c\s[^>]*\bt\s*=\s*["']e["']/i.test(markup)) {
        throw new ExcelWorkbookError('formula')
      }
    }
    position = next
  }
  if (!hasWorkbook || position !== end) throw badContainer()
}

const blank = (value: CellValue | null | undefined) => value == null || (typeof value === 'string' && !value.trim())
const headerMatches = (row: Sheet['data'][number], labels: readonly string[]) =>
  labels.every((label, index) => row[index] === label) && row.slice(labels.length).every(blank)

function readDate(value: CellValue | null | undefined): string {
  const text = value instanceof Date && Number.isFinite(value.valueOf()) && value.valueOf() % 86_400_000 === 0
    ? value.toISOString().slice(0, 10)
    : typeof value === 'string' ? value.trim() : ''
  return parseDate(text) ? text : ''
}

function readTime(value: CellValue | null | undefined): string | null {
  if (blank(value)) return ''
  if (typeof value === 'string') {
    const time = value.trim()
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : null
  }
  let minutes: number | undefined
  if (typeof value === 'number' && value >= 0 && value < 1) {
    const rounded = Math.round(value * 1440)
    if (rounded < 1440 && Math.abs(value * 1440 - rounded) < 1e-6) minutes = rounded
  } else if (value instanceof Date && Number.isFinite(value.valueOf()) && !value.getUTCSeconds() && !value.getUTCMilliseconds()) {
    minutes = value.getUTCHours() * 60 + value.getUTCMinutes()
  }
  return minutes === undefined ? null : `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

function text(value: CellValue | null | undefined, limit: number) {
  if (blank(value)) return ''
  const typed = typeof value === 'string' || typeof value === 'number' ? String(value).trim() : null
  return typed !== null && [...typed].length <= limit ? typed : null
}

const periodValues = {
  vi: ['Sáng', 'Chiều', 'Tối'],
  en: ['Morning', 'Afternoon', 'Evening'],
}
function periodMatches(value: CellValue | null | undefined, time: string, language: TemplateLanguage) {
  if (blank(value)) return true
  const period = time < '12:00' ? 0 : time < '18:00' ? 1 : 2
  return Boolean(time) && typeof value === 'string' &&
    value.trim().toLocaleLowerCase(language) === periodValues[language][period].toLocaleLowerCase(language)
}

export function parseItineraryWorkbook(workbook: Sheet[], tripDays: readonly Pick<TripDay, "date">[]): ImportedDay[] {
  const grouped = new Map<string, ActivityDraft[]>()
  let seenItinerary = false
  let activityCount = 0

  for (const { sheet, data } of workbook) {
    const language = Object.hasOwn(itinerarySheets, sheet)
      ? itinerarySheets[sheet as keyof typeof itinerarySheets] : undefined
    if (!language) {
      const used = data.filter(row => !row.every(blank))
      const labels = pendingSheets.get(sheet)
      if (used.length && !(used.length === 1 && labels && headerMatches(used[0], labels))) {
        throw new ExcelWorkbookError('unsupported', sheet)
      }
      continue
    }
    if (seenItinerary) throw new ExcelWorkbookError('duplicate', sheet)
    seenItinerary = true
    if (!data[0] || !headerMatches(data[0], EXCEL_HEADERS[language])) throw new ExcelWorkbookError('header', sheet, 1)

    data.slice(1).forEach((row, index) => {
      if (row.every(blank)) return
      const fail = (code: WorkbookErrorCode): never => { throw new ExcelWorkbookError(code, sheet, index + 2) }
      if (++activityCount > MAX_ACTIVITY_ROWS) fail('tooManyRows')
      if (row.slice(7).some(cell => !blank(cell))) fail('extraColumn')
      const [number, dateValue, period, timeValue, titleValue, locationValue, notesValue] = row
      const day = typeof number === 'number' ? number
        : typeof number === 'string' && /^\d{1,3}$/.test(number.trim()) ? Number(number.trim()) : 0
      const expected = Number.isInteger(day) && day > 0 ? tripDays[day - 1]?.date : undefined
      if (!expected) fail('day')
      const date = readDate(dateValue)
      if (!date) fail('date')
      if (date !== expected) fail('dayMismatch')
      const time = readTime(timeValue) ?? fail('time')
      if (!periodMatches(period, time, language)) fail('period')
      const title = text(titleValue, 160)
      if (!title) return fail('title')
      const location = text(locationValue, 200) ?? fail('text')
      const notes = text(notesValue, 2000) ?? fail('text')
      if (!grouped.has(date)) grouped.set(date, [])
      grouped.get(date)!.push({ title, time, location, notes })
    })
  }
  if (!seenItinerary) throw new ExcelWorkbookError('missing')
  if (!grouped.size) throw new ExcelWorkbookError('empty')
  return tripDays.flatMap(({ date }) => {
    if (!date) return []
    const activities = grouped.get(date)
    return activities ? [{ date, activities }] : []
  })
}
