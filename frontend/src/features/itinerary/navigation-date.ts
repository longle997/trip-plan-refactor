const formatters = new Map<string, Intl.DateTimeFormat>()

export function formatNavigationDate(isoDate: string, locale: string): string {
  let format = formatters.get(locale)
  if (!format) {
    format = new Intl.DateTimeFormat(locale, {
      day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC',
    })
    formatters.set(locale, format)
  }
  return format.format(new Date(isoDate + 'T00:00:00Z'))
}
