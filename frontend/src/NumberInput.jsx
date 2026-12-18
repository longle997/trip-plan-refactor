import { useRef, useState } from 'react'

export function formatNumberInput(value) {
  const text = String(value ?? '')
  if (!/^[\d,]*$/.test(text)) return text
  const digits = text.replaceAll(',', '')
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

export function parseNumberInput(value) {
  const text = String(value ?? '').trim()
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(text)) return NaN
  return Number(text.replaceAll(',', ''))
}

export default function NumberInput({ id, name, defaultValue = '', required }) {
  const [value, setValue] = useState(() => formatNumberInput(defaultValue))
  const input = useRef(null)

  function change(event) {
    const raw = event.target.value
    const cursor = event.target.selectionStart
    const formatted = formatNumberInput(raw)
    const digitsBeforeCursor = raw.slice(0, cursor).replace(/\D/g, '').length
    setValue(formatted)
    if (formatted !== raw && /^[\d,]*$/.test(raw)) {
      let position = 0
      let digits = 0
      while (position < formatted.length && digits < digitsBeforeCursor) {
        if (/\d/.test(formatted[position])) digits++
        position++
      }
      requestAnimationFrame(() => input.current?.setSelectionRange(position, position))
    }
  }
  function keyDown(event) {
    const { selectionStart: start, selectionEnd: end, value: current } = event.currentTarget
    if (start !== end) return
    if (event.key === 'Backspace' && current[start - 1] === ',') event.currentTarget.setSelectionRange(start - 2, start)
    if (event.key === 'Delete' && current[start] === ',') event.currentTarget.setSelectionRange(start, start + 2)
  }
  return <input ref={input} id={id} name={name} type="text" inputMode="numeric" autoComplete="off" value={value} onChange={change} onKeyDown={keyDown} required={required} />
}
