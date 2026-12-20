export function parseVnd(input: string): string | null {
  const value = input.trim()
  if (!/^\d+$/.test(value) && !/^\d{1,3}([., \u00a0\u202f])\d{3}(?:\1\d{3})*$/.test(value)) return null
  return value.replace(/\D/g, '').replace(/^0+(?=\d)/, '')
}

export function formatVnd(amount: string, locale: string): string {
  return new Intl.NumberFormat(locale).format(BigInt(amount)) + '\u00a0₫'
}

export function groupByFinanceDate<T extends { date: string | null }>(rows: T[]): [string | null, T[]][] {
  const groups = new Map<string | null, T[]>()
  for (const row of rows) {
    if (!groups.has(row.date)) groups.set(row.date, [])
    groups.get(row.date)!.push(row)
  }
  return [...groups].sort(([a], [b]) => a === b ? 0 : !a ? 1 : !b ? -1 : b.localeCompare(a))
}
