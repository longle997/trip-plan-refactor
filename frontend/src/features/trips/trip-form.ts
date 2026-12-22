import type { TripDraft } from '../../shared/lib/contracts.ts'
import { parseDate } from '../../shared/lib/dates.ts'

export function validateTrip(input: TripDraft) {
  const title = input.title.trim()
  if (!title) return { error: 'titleRequired' } as const
  if (title.length > 120) return { error: 'titleTooLong' } as const
  const start = input.startDate ? parseDate(input.startDate) : null
  const end = input.endDate ? parseDate(input.endDate) : null
  if ((input.startDate && !start) || (input.endDate && (!end || !start))) return { error: 'dateInvalid' } as const
  if (start && end) {
    if (start > end) return { error: 'dateOrder' } as const
    if (end.getTime() - start.getTime() >= 366 * 86_400_000) return { error: 'dateRange' } as const
  }
  return { data: {
    title,
    ...(input.startDate ? { startDate: input.startDate } : {}),
    ...(input.endDate ? { endDate: input.endDate } : {}),
    ...(input.itineraryMode ? { itineraryMode: input.itineraryMode } : {}),
  } }
}
