function searchable(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd')
}

export function matchesSectionSearch(fields: string[], query: string) {
  const haystack = searchable(fields.join(' '))
  return searchable(query).trim().split(/\s+/).every(word => haystack.includes(word))
}
