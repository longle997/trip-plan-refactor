import { useRef, useState, type KeyboardEvent } from 'react'
import { cn } from '@/shared/lib/utils'
import { formatNumberInput, groupingCaret } from '@/shared/lib/number-input'
import { Input } from './input'

export function NumberInput({
  id, name, value, defaultValue, required, disabled, className, maxLength, onChange,
  'aria-invalid': ariaInvalid, 'aria-describedby': ariaDescribedBy,
}: {
  id?: string
  name?: string
  value?: string
  defaultValue?: string | number
  required?: boolean
  disabled?: boolean
  className?: string
  maxLength?: number
  onChange?: (value: string) => void
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const controlled = value !== undefined
  const [inner, setInner] = useState(() => formatNumberInput(defaultValue ?? ''))
  const shown = controlled ? value : inner

  function apply(raw: string, cursor: number | null) {
    const formatted = formatNumberInput(raw)
    if (!controlled) setInner(formatted)
    onChange?.(formatted)
    if (formatted !== raw && /^[\d,]*$/.test(raw) && cursor != null) {
      const position = groupingCaret(raw, formatted, cursor)
      requestAnimationFrame(() => input.current?.setSelectionRange(position, position))
    }
  }

  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    const node = event.currentTarget
    const start = node.selectionStart
    const end = node.selectionEnd
    if (start == null || end == null || start !== end) return
    if (event.key === 'Backspace' && node.value[start - 1] === ',') node.setSelectionRange(start - 2, start)
    if (event.key === 'Delete' && node.value[start] === ',') node.setSelectionRange(start, start + 2)
  }

  return <Input ref={input} id={id} name={name} type="text" inputMode="numeric" autoComplete="off"
    required={required} disabled={disabled} maxLength={maxLength} className={cn('tabular-nums', className)}
    aria-invalid={ariaInvalid} aria-describedby={ariaDescribedBy} value={shown}
    onChange={event => apply(event.currentTarget.value, event.currentTarget.selectionStart)}
    onKeyDown={keyDown} />
}
