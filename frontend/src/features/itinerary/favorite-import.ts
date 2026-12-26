export function placeSelectionKey(kind: string, id: string) {
  return `${kind}:${id}`
}

export function favouriteActivityLocation(
  row: { values?: Record<string, string>; place?: string; name?: string; location?: string },
  isCheckIn: boolean,
) {
  const values = row?.values ?? {}
  const name = String(isCheckIn ? (values.name || values.place || row.place) : (values.name || row.name) || '').trim()
  const location = String(values.location || row.location || '').trim()
  if (name && location) return `${name}, ${location}`
  return name || location
}

export function favouriteCountedActionLayout(countedLength: number) {
  if (countedLength <= 0) return 'none'
  if (countedLength === 1) return 'single'
  if (countedLength === 2) return 'pair'
  return 'overflow'
}

export function checkInMapQuery(place: string | undefined) {
  return String(place ?? '').trim()
}

export function foodMapQuery(row: { values?: Record<string, string>; location?: string; name?: string }) {
  const location = String(row?.values?.location ?? row?.location ?? '').trim()
  return location || String(row?.values?.name ?? row?.name ?? '').trim()
}

export function rowMapQuery(
  row: { values?: Record<string, string>; location?: string; place?: string; name?: string },
  isCheckIn: boolean,
) {
  return isCheckIn
    ? checkInMapQuery(row.values?.location || row.values?.name || row.location || row.place)
    : foodMapQuery(row)
}
