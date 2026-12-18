import { newId, standardSectionIds } from './model.js'

export const sheets = [
  { name: 'Lịch trình', key: 'activities', columns: ['Ngày số', 'Ngày (YYYY-MM-DD)', 'Buổi (Sáng/Chiều/Tối)', 'Giờ bắt đầu', 'Hoạt động', 'Địa điểm', 'Ghi chú'], section: 'itinerary' },
  { name: 'Thành viên', key: 'people', columns: ['Tên', 'Số điện thoại'], section: 'people' },
  { name: 'Chi phí', key: 'expenses', columns: ['Nội dung', 'Số tiền (VND)', 'Người thanh toán', 'Ngày (YYYY-MM-DD)', 'Ghi chú'], section: 'expenses' },
  { name: 'Khách sạn', key: 'hotels', columns: ['Tên', 'Địa điểm', 'Số điện thoại'], section: 'hotel' },
  { name: 'Di chuyển', key: 'transit', columns: ['Loại (Máy bay/Ô tô)', 'Giờ khởi hành', 'Giờ đến', 'Điểm đón', 'Số điện thoại', 'Ngày (YYYY-MM-DD)', 'Tên', 'Ngày đến (YYYY-MM-DD)'], section: 'transit' },
  { name: 'Xe thuê', key: 'rentalVehicles', columns: ['Tên', 'Số điện thoại', 'Địa điểm', 'Ngày nhận (YYYY-MM-DD)', 'Ngày trả (YYYY-MM-DD)'], section: 'transit' },
  { name: 'Check-in', key: 'checkIns', columns: ['Tên', 'Địa điểm', 'Giá (VND)'], section: 'favourite' },
  { name: 'Ăn uống', key: 'foodPlaces', columns: ['Tên', 'Địa điểm', 'Giờ mở cửa (HH:MM)', 'Giờ đóng cửa (HH:MM)', 'Giá (VND)', 'Đã ăn (Có/Không)'], section: 'favourite' },
]
export const templateSheets = () => sheets.map(sheet => ({ sheet: sheet.name, data: [sheet.columns.map(value => ({ value, fontWeight: 'bold' }))] }))
export const present = (imported, key) => Object.prototype.hasOwnProperty.call(imported || {}, key)
const text = value => value == null ? '' : String(value).trim()
function date(value) {
  if (value == null || value === '') return ''
  if (value instanceof Date && Number.isFinite(value.valueOf())) value = value.toISOString().slice(0, 10)
  else if (typeof value === 'number' && Number.isFinite(value) && value >= 1 && value <= 2958465) value = new Date(Math.round((value - 25569) * 86400000)).toISOString().slice(0, 10)
  value = text(value)
  const d = new Date(`${value}T00:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000') || !Number.isFinite(d.valueOf()) || d.toISOString().slice(0, 10) !== value) throw new Error('Ngày phải có định dạng YYYY-MM-DD.')
  return value
}
function time(value) {
  if (value == null || value === '') return ''
  if (value instanceof Date && Number.isFinite(value.valueOf())) {
    if (value.getUTCSeconds() || value.getUTCMilliseconds()) throw new Error('Giờ chỉ hỗ trợ đến phút.')
    return `${String(value.getUTCHours()).padStart(2, '0')}:${String(value.getUTCMinutes()).padStart(2, '0')}`
  }
  if (typeof value === 'number' && value >= 0 && value < 1) {
    const minutes = Math.round(value * 1440)
    if (minutes >= 1440) throw new Error('Giờ không hợp lệ.')
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
  }
  value = text(value)
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new Error('Giờ phải có định dạng HH:MM.')
  return value
}
function required(value, label, limit = 120) {
  value = text(value)
  if (!value || value.length > limit) throw new Error(`${label} là bắt buộc (tối đa ${limit} ký tự).`)
  return value
}
function optional(value, label, limit) {
  value = text(value)
  if (limit != null && value.length > limit) throw new Error(`${label} tối đa ${limit} ký tự.`)
  return value
}
function vnd(value, { allowZero = false } = {}) {
  if (value == null || text(value) === '') {
    if (allowZero) return ''
    throw new Error('Số tiền phải là số nguyên dương.')
  }
  const amount = Number(value)
  if (!Number.isSafeInteger(amount) || amount < (allowZero ? 0 : 1)) throw new Error(allowZero ? 'Nhập số tiền nguyên không âm bằng VND.' : 'Số tiền phải là số nguyên dương.')
  return allowZero ? String(amount) : amount
}
const phone = value => optional(value, 'Số điện thoại', 40)
const activityLegacyColumns = ['Ngày số', 'Ngày (YYYY-MM-DD)', 'Buổi (Sáng/Chiều/Tối)', 'Giờ bắt đầu', 'Hoạt động', 'Chi tiết', 'Địa điểm', 'Ghi chú']
function sheetColumns(spec, header) {
  if (spec.key === 'activities' && activityLegacyColumns.every((name, index) => text(header?.[index]) === name) && !(header || []).slice(activityLegacyColumns.length).some(text)) {
    return activityLegacyColumns
  }
  if (spec.key === 'transit' && !text(header?.[6])) return spec.columns.slice(0, 6)
  if (spec.key === 'transit' && !text(header?.[7])) return spec.columns.slice(0, 7)
  return spec.columns
}
const parsers = {
  activities: (r, columns) => {
    const day = Number(r[0]); if (!Number.isInteger(day) || day < 1 || day > 366) throw new Error('Ngày số phải từ 1 đến 366.')
    const start = time(r[3])
    const part = { 'Sáng': 'Morning', 'Chiều': 'Afternoon', 'Tối': 'Night' }[text(r[2])] || (!text(r[2]) ? (!start || start < '12:00' ? 'Morning' : start < '18:00' ? 'Afternoon' : 'Night') : null)
    if (!part) throw new Error('Buổi phải là Sáng, Chiều hoặc Tối.')
    const legacy = columns.includes('Chi tiết')
    return { day, date: date(r[1]), part, time: start, name: required(r[4], 'Hoạt động'), detail: '', location: optional(r[legacy ? 6 : 5], 'Địa điểm', 160), note: optional(r[legacy ? 7 : 6], 'Ghi chú') }
  },
  people: r => ({ name: required(r[0], 'Tên'), phone: phone(r[1]) }),
  expenses: r => ({ name: required(r[0], 'Nội dung'), amount: vnd(r[1]), payer: required(r[2], 'Người thanh toán'), date: date(r[3]), notes: optional(r[4], 'Ghi chú', 500) }),
  hotels: r => ({ name: required(r[0], 'Tên'), location: required(r[1], 'Địa điểm', 160), phone: phone(r[2]), photos: [] }),
  transit: r => { const mode = { 'Máy bay': 'Plane', 'Ô tô': 'Car' }[text(r[0])]; if (!mode) throw new Error('Loại phải là Máy bay hoặc Ô tô.'); const start = time(r[1]); if (!start) throw new Error('Giờ khởi hành là bắt buộc.'); return { mode, start, arrival: time(r[2]), pickup: required(r[3], 'Điểm đón', 160), phone: phone(r[4]), date: date(r[5]), name: optional(r[6], 'Tên', 120), arrivalDate: date(r[7]) } },
  rentalVehicles: r => ({ name: required(r[0], 'Tên'), phone: phone(r[1]), location: optional(r[2], 'Địa điểm', 160), pickupDate: date(r[3]), returnDate: date(r[4]) }),
  checkIns: r => ({ place: required(r[0], 'Tên', 160), location: optional(r[1], 'Địa điểm', 160), fee: vnd(r[2], { allowZero: true }) }),
  foodPlaces: r => {
    const start = text(r[2]) ? time(r[2]) : ''
    const end = text(r[3]) ? time(r[3]) : ''
    if (Boolean(start) !== Boolean(end)) throw new Error('Nhập cả giờ mở cửa và giờ đóng cửa.')
    const eaten = text(r[5])
    if (eaten && eaten !== 'Có' && eaten !== 'Không') throw new Error('Đã ăn phải là Có hoặc Không.')
    return { name: required(r[0], 'Tên', 120), location: optional(r[1], 'Địa điểm', 160), hours: start ? `${start} – ${end}` : '', priceText: vnd(r[4], { allowZero: true }), eaten: eaten === 'Có', photos: [] }
  },
}
export function parseWorkbook(workbook) {
  if (!Array.isArray(workbook)) throw new Error('Hãy dùng đúng mẫu Excel, với ít nhất một trang tính đã biết.')
  const result = {}
  let known = 0
  for (const spec of sheets) {
    const matches = workbook.filter(sheet => sheet.sheet === spec.name)
    if (matches.length > 1) throw new Error(`Trang tính ${spec.name} xuất hiện nhiều lần.`)
    if (matches.length === 0) continue
    known += 1
    if (!Array.isArray(matches[0].data)) throw new Error(`${spec.name}: tiêu đề cột không đúng mẫu.`)
    const rows = matches[0].data
    if (rows.length > 1001) throw new Error(`${spec.name}: tối đa 1000 dòng dữ liệu.`)
    const columns = sheetColumns(spec, rows[0])
    if (columns.some((header, index) => text(rows[0]?.[index]) !== header) || (rows[0] || []).slice(columns.length).some(text)) throw new Error(`${spec.name}: tiêu đề cột không đúng mẫu.`)
    result[spec.key] = []
    for (let index = 1; index < rows.length; index++) {
      const row = rows[index] || []
      if (!row.some(value => value != null && text(value))) continue
      try {
        if (row.slice(columns.length).some(text)) throw new Error('Có dữ liệu ngoài các cột của mẫu.')
        result[spec.key].push(parsers[spec.key](row, columns))
      } catch (error) { throw new Error(`${spec.name}, dòng ${index + 1}: ${error.message}`) }
    }
  }
  if (!known) throw new Error('Hãy dùng đúng mẫu Excel, với ít nhất một trang tính đã biết.')
  const dates = new Map()
  for (const activity of result.activities || []) {
    if (activity.date && dates.has(activity.day) && dates.get(activity.day) !== activity.date) throw new Error(`Lịch trình: các ngày của Ngày ${activity.day} không khớp.`)
    if (activity.date) dates.set(activity.day, activity.date)
  }
  return result
}

function withSection(trip, sectionId) {
  const order = trip.sectionOrder || standardSectionIds
  return order.includes(sectionId) ? trip : { ...trip, sectionOrder: [...order, sectionId] }
}

function mappedRows(imported, key, id, pictures) {
  const assets = pictures?.[key] || {}
  return imported[key].map((row, index) => {
    const next = { ...row, id: id(), values: {} }
    if (key === 'hotels' || key === 'foodPlaces') next.photos = assets[index] ? [...assets[index]] : []
    if (key === 'expenses' && assets[index]?.[0]) next.bill = assets[index][0]
    return next
  })
}

function applyList(trip, imported, key, mode, id, pictures) {
  if (!present(imported, key)) return trip
  const incoming = mappedRows(imported, key, id, pictures)
  const current = trip[key] || []
  const next = mode === 'append' ? (incoming.length ? [...current, ...incoming] : current) : incoming
  if (mode === 'append' && !incoming.length) return trip
  const spec = sheets.find(sheet => sheet.key === key)
  let result = { ...trip, [key]: next }
  if (key === 'hotels' && mode !== 'append') result = { ...result, votes: {} }
  return withSection(result, spec.section)
}

function applyDays(trip, imported, mode, id) {
  if (!present(imported, 'activities')) return trip
  const rows = imported.activities
  if (mode === 'append') {
    if (!rows.length) return trip
    const extraCount = Math.max(...rows.map(row => row.day))
    const extra = Array.from({ length: extraCount }, () => ({ id: id(), date: '', activities: [] }))
    for (const { day, date, ...activity } of rows) {
      if (date) extra[day - 1].date = date
      extra[day - 1].activities.push({ ...activity, id: id(), map: '', values: {} })
    }
    return withSection({ ...trip, days: [...(trip.days || []), ...extra] }, 'itinerary')
  }
  if (!rows.length) return withSection({ ...trip, days: [{ id: id(), date: '', activities: [] }] }, 'itinerary')
  const count = Math.max(...rows.map(row => row.day))
  const days = Array.from({ length: count }, () => ({ id: id(), date: '', activities: [] }))
  for (const { day, date, ...activity } of rows) {
    if (date) days[day - 1].date = date
    days[day - 1].activities.push({ ...activity, id: id(), map: '', values: {} })
  }
  return withSection({ ...trip, days }, 'itinerary')
}

export function applyTripData(trip, imported, options = {}) {
  const mode = options.mode === 'append' ? 'append' : 'replace'
  const id = options.id || newId
  const pictures = options.pictures || {}
  if (trip.settlement && present(imported, 'people')) throw new Error('Không thể nhập Thành viên khi chuyến đi đã có quyết toán.')
  if (trip.settlement && mode === 'replace' && present(imported, 'expenses')) throw new Error('Không thể thay thế Chi phí khi chuyến đi đã có quyết toán.')
  if (mode === 'append' && !sheets.some(sheet => present(imported, sheet.key) && imported[sheet.key].length)) throw new Error('Tệp chưa có dữ liệu để nhập.')
  let next = applyDays(trip, imported, mode, id)
  next = applyList(next, imported, 'people', mode, id, pictures)
  next = applyList(next, imported, 'expenses', mode, id, pictures)
  next = applyList(next, imported, 'hotels', mode, id, pictures)
  next = applyList(next, imported, 'transit', mode, id, pictures)
  next = applyList(next, imported, 'rentalVehicles', mode, id, pictures)
  next = applyList(next, imported, 'checkIns', mode, id, pictures)
  next = applyList(next, imported, 'foodPlaces', mode, id, pictures)
  return next
}

export function replaceTripData(trip, imported, id = newId) {
  return applyTripData(trip, imported, { mode: 'replace', id })
}

export function previewLines(imported, mode, counts = {}) {
  const append = mode === 'append'
  return sheets.map(sheet => {
    if (!present(imported, sheet.key)) return `${sheet.name}: Không có trong tệp — giữ nguyên`
    const n = imported[sheet.key].length
    const images = counts[sheet.key] || 0
    const photo = (sheet.key === 'hotels' || sheet.key === 'foodPlaces' || sheet.key === 'expenses') && images > 0 ? ` · ${images} ảnh` : ''
    if (append) return n ? `${sheet.name}: Thêm ${n} dòng${photo}` : `${sheet.name}: 0 dòng — giữ nguyên${photo}`
    return n ? `${sheet.name}: Thay thế ${n} dòng${photo}` : `${sheet.name}: 0 dòng — sẽ xóa${photo}`
  })
}
