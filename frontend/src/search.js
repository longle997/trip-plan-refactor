import { createElement as h, useRef, useState } from 'react'
import { formatDate, formatMoney } from './model.js'

export function normalizeQuery(query) {
  return String(query ?? '').trim().toLocaleLowerCase('vi')
}

export function textMatches(value, query) {
  const needle = normalizeQuery(query)
  if (!needle) return true
  return String(value ?? '').toLocaleLowerCase('vi').includes(needle)
}

export function filterByQuery(items, query, textsForItem) {
  const needle = normalizeQuery(query)
  if (!needle) return items
  return items.filter(item => textsForItem(item).some(text => String(text ?? '').toLocaleLowerCase('vi').includes(needle)))
}

export function suggestionValues(items, textsForItem) {
  const seen = new Set()
  const values = []
  for (const item of items) {
    for (const text of textsForItem(item)) {
      const trimmed = String(text ?? '').trim()
      if (!trimmed) continue
      const key = trimmed.toLocaleLowerCase('vi')
      if (seen.has(key)) continue
      seen.add(key)
      values.push(trimmed)
    }
  }
  return values.sort((a, b) => a.localeCompare(b, 'vi'))
}

export function expenseSearchTexts(row) {
  const amount = row?.amount
  const date = row?.date
  const formattedDate = date ? formatDate(date) : ''
  return [
    row?.name,
    row?.notes,
    row?.payer,
    amount,
    amount === 0 || amount ? formatMoney(amount) : '',
    date,
    formattedDate === '—' ? '' : formattedDate,
  ]
}

export function favouriteSearchTexts(row, checkIn) {
  return checkIn ? [row?.place, row?.location] : [row?.name, row?.location]
}

export function matchingSuggestions(suggestions, query) {
  const needle = normalizeQuery(query)
  if (!needle) return []
  return suggestions.filter(value => String(value ?? '').toLocaleLowerCase('vi').includes(needle))
}

export function SectionSearch({ id, value, onChange, suggestions, placeholder }) {
  const inputRef = useRef(null)
  const [dismissed, setDismissed] = useState(false)
  const matches = matchingSuggestions(suggestions, value)
  const showSuggestions = !dismissed && matches.length > 0
  const listId = `${id}-suggestions`
  return h('div', { className: 'section-search' },
    h('label', { htmlFor: id }, 'Tìm kiếm'),
    h('div', { className: 'section-search-control' }, h('input', {
      ref: inputRef,
      id,
      type: 'search',
      value,
      autoComplete: 'off',
      placeholder,
      role: 'combobox',
      'aria-autocomplete': 'list',
      'aria-expanded': showSuggestions ? 'true' : 'false',
      'aria-controls': showSuggestions ? listId : undefined,
      onChange: event => { setDismissed(false); onChange(event.target.value) },
    }), value ? h('button', {
      type: 'button',
      className: 'section-search-clear',
      'aria-label': 'Xóa tìm kiếm',
      onPointerDown: event => event.preventDefault(),
      onClick: () => { onChange(''); inputRef.current?.focus() },
    }, '×') : null),
    showSuggestions ? h('ul', { id: listId, className: 'section-search-suggestions', role: 'listbox' },
      matches.map(option => h('li', { key: option, role: 'option' },
        h('button', {
          type: 'button',
          onMouseDown: event => event.preventDefault(),
          onClick: () => { setDismissed(true); onChange(option); inputRef.current?.focus() },
        }, option),
      )),
    ) : null,
  )
}
