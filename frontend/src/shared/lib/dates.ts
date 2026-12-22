export function parseDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000')) return null
  const value = new Date(date + 'T00:00:00Z')
  return !Number.isNaN(value.getTime()) && value.toISOString().slice(0, 10) === date ? value : null
}

export function formatDate(date: string, locale: string) {
  const value = parseDate(date)
  return value
    ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(value)
    : date
}

// Day after the last itinerary day, skipping used dates; blank when that day is undated.
export function nextTripDate(days: readonly { date: string | null }[]) {
  const next = parseDate(days.at(-1)?.date ?? '')
  if (!next) return ''
  const used = new Set(days.map(day => day.date))
  do {
    next.setUTCDate(next.getUTCDate() + 1)
  } while (used.has(next.toISOString().slice(0, 10)))
  return parseDate(next.toISOString().slice(0, 10)) ? next.toISOString().slice(0, 10) : ''
}
