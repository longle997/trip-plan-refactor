import type { ImportMode } from './itinerary-workbook.ts'

export function workbookCanSubmit(
  mode: ImportMode,
  sheets: Partial<Record<string, readonly unknown[]>> | undefined,
  confirmed: boolean,
): boolean {
  if (!confirmed || !sheets) return false
  const included = Object.values(sheets).filter(rows => rows !== undefined)
  return mode === 'replace' ? included.length > 0 : included.some(rows => rows.length > 0)
}
