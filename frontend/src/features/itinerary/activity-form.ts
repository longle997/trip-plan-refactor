import type { Activity, ActivityDraft } from '../../shared/lib/contracts.ts'

export function validateActivity(input: ActivityDraft) {
  const title = input.title.trim()
  if (!title) return { error: 'titleRequired' } as const
  if (title.length > 160) return { error: 'activityTitleTooLong' } as const
  if (input.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.time)) return { error: 'timeInvalid' } as const
  const location = input.location.trim()
  const notes = input.notes.trim()
  if (location.length > 200 || notes.length > 2000) return { error: 'invalidRequest' } as const
  return { data: { ...input, title, location, notes } }
}

export const periods = ['morning', 'afternoon', 'evening', 'unscheduled'] as const
export type Period = (typeof periods)[number]

function period(time: string): Period {
  if (!time) return 'unscheduled'
  if (time < '12:00') return 'morning'
  if (time < '18:00') return 'afternoon'
  return 'evening'
}

export function sortActivities(activities: Activity[]) {
  return [...activities].sort((left, right) => (left.time || '99:99').localeCompare(right.time || '99:99'))
}

export function groupActivities(activities: Activity[]): [Period, Activity[]][] {
  const sorted = sortActivities(activities)
  return periods.map<[Period, Activity[]]>(value => [value, sorted.filter(activity => (activity.dayPart ?? period(activity.time)) === value)])
    .filter(([, rows]) => rows.length > 0)
}
