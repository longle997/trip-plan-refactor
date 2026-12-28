export function formatNumberInput(value: string | number | undefined) {
  const text = String(value ?? '')
  if (!/^[\d,]*$/.test(text)) return text
  const digits = text.replaceAll(',', '')
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

export function parseNumberInput(value: string) {
  const text = String(value ?? '').trim()
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(text)) return NaN
  return Number(text.replaceAll(',', ''))
}

export function groupingCaret(raw: string, formatted: string, cursor: number) {
  const digitsBeforeCursor = raw.slice(0, cursor).replace(/\D/g, '').length
  let position = 0
  let digits = 0
  while (position < formatted.length && digits < digitsBeforeCursor) {
    if (/\d/.test(formatted[position]!)) digits++
    position++
  }
  return position
}
