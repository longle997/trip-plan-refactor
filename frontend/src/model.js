const dateFormatter = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' })
const moneyFormatter = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' })

export const newId = () => crypto.randomUUID()
export const formatMoney = amount => moneyFormatter.format(amount)
export const standardSectionIds = ['itinerary', 'people', 'expenses', 'hotel', 'transit', 'favourite']

export function removeSection(trip, id) {
  if (id === 'itinerary') throw new Error('Lịch trình là mục chính của chuyến đi.')
  if (trip.settlement && (id === 'people' || id === 'expenses')) throw new Error('Không thể xóa mục này khi chuyến đi có dữ liệu quyết toán. Hãy giữ lại lịch sử thành viên và chi phí.')
  const { [id]: removed, ...columns } = trip.columns
  const changes = {}
  if (id === 'hotel') {
    changes.hotels = []
    changes.votes = {}
  } else if (id === 'favourite') {
    changes.checkIns = []
    changes.foodPlaces = []
  } else if (['people', 'expenses', 'transit'].includes(id)) {
    changes[id] = []
    if (id === 'transit') {
      changes.rentalVehicles = []
      delete columns.rentalVehicles
    }
  }
  return {
    ...trip, ...changes, columns,
    sectionOrder: (trip.sectionOrder || standardSectionIds).filter(section => section !== id),
    customSections: trip.customSections.filter(section => section.id !== id),
  }
}

export function restoreSection(trip, id) {
  const order = trip.sectionOrder || standardSectionIds
  return order.includes(id) ? trip : { ...trip, sectionOrder: [...order, id] }
}

function dateValue(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000')) return null
  const value = new Date(`${date}T00:00:00Z`)
  return Number.isFinite(value.valueOf()) && value.toISOString().slice(0, 10) === date ? value : null
}

export function formatDate(date) {
  const value = dateValue(date)
  return value ? dateFormatter.format(value) : '—'
}

export function addDate(date, days) {
  const value = dateValue(date)
  if (!value) return ''
  value.setUTCDate(value.getUTCDate() + days)
  return value.getUTCFullYear() >= 1 && value.getUTCFullYear() <= 9999 ? value.toISOString().slice(0, 10) : ''
}

export function mapUrl(location, storedUrl) {
  if (!storedUrl) return location ? `https://maps.google.com/?q=${encodeURIComponent(location)}` : ''
  try {
    const url = new URL(storedUrl)
    const googleMaps = ['maps.google.com', 'maps.app.goo.gl'].includes(url.hostname)
      || (['google.com', 'www.google.com', 'www.google.com.vn', 'goo.gl'].includes(url.hostname)
        && /^\/maps(?:\/|$)/.test(url.pathname))
    return googleMaps && url.protocol === 'https:' && !url.username && !url.password ? url.href : ''
  } catch {
    return ''
  }
}

export function newTrip({ title, mode, date = '', userId }) {
  return {
    id: newId(), title, mode, revision: 1, ownerId: userId, members: [],
    shareKey: newId(), days: [{ id: newId(), date, activities: [] }],
    people: [], expenses: [], hotels: [], votes: {}, transit: [], rentalVehicles: [], checkIns: [], foodPlaces: [], customSections: [], columns: {},
    sectionOrder: [...standardSectionIds],
  }
}

export function roleFor(trip, userId, key) {
  if (userId && trip.ownerId === userId) return 'owner'
  if (userId && trip.members.includes(userId)) return 'editor'
  return key && key === trip.shareKey ? 'viewer' : null
}

export function hotelTally(hotels, votes) {
  const counts = Object.fromEntries(hotels.map(({ id }) => [id, 0]))
  for (const id of Object.values(votes)) {
    if (Object.hasOwn(counts, id)) counts[id] += 1
  }
  const values = Object.values(counts)
  const highest = Math.max(0, ...values)
  return { counts, highest, tied: highest > 0 && values.filter(count => count === highest).length > 1 }
}

export function tripRoute(id, key = '') {
  const search = key ? `?k=${encodeURIComponent(key)}` : ''
  return `#/trip/${encodeURIComponent(id)}${search}`
}

export function parseTripRoute(input, origin = window.location.origin) {
  try {
    const url = new URL(input.trim(), origin)
    const [path, search] = url.hash.slice(1).split('?')
    const match = /^\/trip\/([a-z\d-]{1,80})$/i.exec(path)
    if (!match || url.origin !== origin) return null
    const key = new URLSearchParams(search).get('k') || ''
    return { id: match[1], key }
  } catch {
    return null
  }
}

const same = (first, second) => JSON.stringify(first) === JSON.stringify(second)
const keyedRows = rows => Array.isArray(rows) && rows.every(row => row && typeof row.id === 'string')
const fields = value => value && typeof value === 'object' && !Array.isArray(value)

export function mergePolledTrip(previous, next, identity) {
  const privilege = { viewer: 0, editor: 1, owner: 2 }
  // Fail closed on an observed downgrade, even if that response is older.
  if (previous?.identity === identity && previous.trip.revision > next.trip.revision
      && (privilege[next.role] ?? -1) >= (privilege[previous.role] ?? -1)) return previous
  const preserveShareKey = previous?.identity === identity && previous.role === 'owner' && next.role === 'owner'
    && previous.trip.shareKey && !Object.hasOwn(next.trip, 'shareKey')
  return { ...next, trip: preserveShareKey ? { ...next.trip, shareKey: previous.trip.shareKey } : next.trip, identity }
}

export function rebaseTrip(base, draft, latest) {
  if (same(base, draft) || same(draft, latest)) return latest
  if (Array.isArray(base?.sectionOrder) && Array.isArray(draft?.sectionOrder) && Array.isArray(latest?.sectionOrder)) {
    const changedOrder = !same(base.sectionOrder, draft.sectionOrder)
    if (changedOrder && !same(base.sectionOrder, latest.sectionOrder)) {
      throw new Error('Các mục đã thay đổi. Đóng biểu mẫu và kiểm tra lại danh sách mục.')
    }
    const sectionData = { people: 'people', expenses: 'expenses', hotel: 'hotels', transit: 'transit', favourite: 'checkIns' }
    for (const [id, field] of Object.entries(sectionData)) {
      const draftExtra = (id === 'transit' && (!same(base.rentalVehicles, draft.rentalVehicles) || !same(base.columns?.rentalVehicles, draft.columns?.rentalVehicles)))
        || (id === 'favourite' && !same(base.foodPlaces, draft.foodPlaces))
      const latestExtra = (id === 'hotel' && !same(base.votes, latest.votes))
        || (id === 'transit' && (!same(base.rentalVehicles, latest.rentalVehicles) || !same(base.columns?.rentalVehicles, latest.columns?.rentalVehicles)))
        || (id === 'favourite' && !same(base.foodPlaces, latest.foodPlaces))
      if (base.sectionOrder.includes(id) && !latest.sectionOrder.includes(id)
          && (!same(base[field], draft[field]) || !same(base.columns?.[id], draft.columns?.[id]) || draftExtra)) {
        throw new Error('Mục bạn đang sửa đã bị xóa. Đóng biểu mẫu và kiểm tra lại danh sách mục.')
      }
      if (base.sectionOrder.includes(id) && !draft.sectionOrder.includes(id)
          && (!same(base[field], latest[field]) || !same(base.columns?.[id], latest.columns?.[id]) || latestExtra)) {
        throw new Error('Nội dung mục đã thay đổi. Đóng biểu mẫu và kiểm tra lại trước khi xóa.')
      }
    }
    for (const section of base.customSections || []) {
      if (!draft.sectionOrder.includes(section.id) && base.sectionOrder.includes(section.id)) {
        const current = (latest.customSections || []).find(item => item.id === section.id)
        if (!same(section, current) || !same(base.columns?.[section.id], latest.columns?.[section.id])) {
          throw new Error('Nội dung mục đã thay đổi. Đóng biểu mẫu và kiểm tra lại trước khi xóa.')
        }
      }
    }
  }
  if (Array.isArray(base?.days) && Array.isArray(draft?.days) && Array.isArray(latest?.days)) {
    const activityMap = days => new Map(days.flatMap(day =>
      day.activities.map(activity => [activity.id, { dayId: day.id, activity }])
    ))
    const before = activityMap(base.days)
    const after = activityMap(draft.days)
    const current = activityMap(latest.days)
    for (const [id, oldEntry] of before) {
      const moved = after.get(id)
      if (moved && moved.dayId !== oldEntry.dayId && !same(current.get(id), oldEntry)) {
        throw new Error('Hoạt động đã được thay đổi bởi người khác. Đóng biểu mẫu và kiểm tra lại lịch trình.')
      }
    }
  }
  if (base === undefined && keyedRows(draft) && keyedRows(latest)) base = []
  if (base === undefined && fields(draft) && fields(latest)) base = {}
  if (keyedRows(base) && keyedRows(draft) && keyedRows(latest)) {
    const before = new Map(base.map(row => [row.id, row]))
    const after = new Map(draft.map(row => [row.id, row]))
    const current = new Map(latest.map(row => [row.id, row]))
    for (const [id, row] of after) {
      if (before.has(id) && !current.has(id) && !same(before.get(id), row)) {
        throw new Error('Mục bạn đang sửa đã bị xóa. Hãy đóng biểu mẫu để tiếp tục.')
      }
    }
    for (const [id, oldRow] of before) {
      if (!after.has(id) && current.has(id) && !same(oldRow, current.get(id))) {
        throw new Error('Mục bạn định xóa đã thay đổi. Đóng biểu mẫu và kiểm tra lại.')
      }
    }
    const rows = latest
      .filter(row => !before.has(row.id) || after.has(row.id))
      .map(row => after.has(row.id) ? rebaseTrip(before.get(row.id), after.get(row.id), row) : row)
    const merged = [...rows, ...draft.filter(row => !before.has(row.id) && !current.has(row.id))]
    const originalOrder = [...before.keys()].filter(id => after.has(id))
    const editedOrder = [...after.keys()].filter(id => before.has(id))
    if (same(originalOrder, editedOrder)) return merged
    const byId = new Map(merged.map(row => [row.id, row]))
    return [...[...after.keys()].filter(id => byId.has(id)).map(id => byId.get(id)), ...merged.filter(row => !after.has(row.id))]
  }
  if (fields(base) && fields(draft) && fields(latest)) {
    const changes = Object.keys(draft).map(key => [key, rebaseTrip(base[key], draft[key], latest[key])])
    const result = { ...latest, ...Object.fromEntries(changes) }
    for (const key of Object.keys(base)) {
      if (!Object.hasOwn(draft, key)) {
        if (Object.hasOwn(latest, key) && !same(base[key], latest[key])) {
          throw new Error('Nội dung bạn định xóa đã thay đổi. Đóng biểu mẫu và kiểm tra lại.')
        }
        delete result[key]
      }
    }
    return result
  }
  if (!same(base, latest)) {
    throw new Error('Nội dung đã thay đổi bởi người khác. Đóng biểu mẫu và kiểm tra lại.')
  }
  return draft
}
