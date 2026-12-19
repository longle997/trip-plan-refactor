import type { TripDraft } from '../../shared/lib/contracts.ts'
import { parseDate } from '../../shared/lib/dates.ts'

export function validateTrip(input: TripDraft) {
  const title = input.title.trim()
  if (!title) return { error: 'titleRequired' } as const
  if (title.length > 120) return { error: 'titleTooLong' } as const
  const start = parseDate(input.startDate)
  const end = parseDate(input.endDate)
  if (!start || !end) return { error: 'dateInvalid' } as const
  if (start > end) return { error: 'dateOrder' } as const
  if (end.getTime() - start.getTime() >= 366 * 86_400_000) return { error: 'dateRange' } as const
  return { data: { ...input, title } }
}
