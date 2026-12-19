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
