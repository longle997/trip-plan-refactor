export function nextEatenStatus(current: string | undefined) {
  return current === 'yes' ? 'no' : 'yes'
}

export function displayOrEmpty(value: string | undefined, empty: string) {
  const text = String(value ?? '').trim()
  return text || empty
}

export function foodHoursText(opens: string | undefined, closes: string | undefined, clock: (value: string) => string) {
  const start = String(opens ?? '').trim()
  const end = String(closes ?? '').trim()
  if (!start || !end) return ''
  return `${clock(start)} – ${clock(end)}`
}
