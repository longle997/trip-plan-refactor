import type { SectionEntry } from '@/shared/lib/contracts'

export type FavoriteKind = 'check-in' | 'food'

export function placeSelectionKey(kind: FavoriteKind, id: string) {
  return `${kind}:${id}`
}

export function favoriteActivityLocation(row: Pick<SectionEntry, 'values'>) {
  const name = String(row.values.name ?? '').trim()
  const location = String(row.values.location ?? '').trim()
  if (name && location) return `${name}, ${location}`
  return name || location
}

export function favoriteMapQuery(row: Pick<SectionEntry, 'values'>) {
  return String(row.values.location ?? '').trim() || String(row.values.name ?? '').trim()
}

export function favoritePollOptionName(row: Pick<SectionEntry, 'values'>) {
  return String(row.values.name ?? '').trim()
}

export function favoriteCountedActionLayout(countedLength: number) {
  if (countedLength <= 0) return 'none'
  if (countedLength === 1) return 'single'
  if (countedLength === 2) return 'pair'
  return 'overflow'
}

export function pollOptionNamesFromSelection(
  keys: Iterable<string>,
  rowByKey: (key: string) => Pick<SectionEntry, 'values'> | undefined,
) {
  return [...keys].flatMap(key => {
    const name = rowByKey(key) ? favoritePollOptionName(rowByKey(key)!) : ''
    return name ? [name] : []
  })
}
