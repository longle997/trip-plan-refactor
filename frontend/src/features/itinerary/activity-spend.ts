import type { Expense, ExpenseDraft, TripDay } from '@/shared/lib/contracts'

export function parseOptionalAmount(value: string) {
  const text = String(value ?? '').trim()
  if (!text) return null
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(text)) throw new Error('invalidAmount')
  const amount = Number(text.replaceAll(',', ''))
  if (!Number.isSafeInteger(amount) || amount < 1) throw new Error('invalidAmount')
  return amount
}

export function expensesForActivity(expenses: Expense[] | undefined, activityId: string | undefined) {
  if (!activityId) return []
  return (expenses || []).filter(expense => expense.activityId === activityId)
}

export function activitySpendTotal(expenses: Expense[] | undefined, activityId: string | undefined) {
  return expensesForActivity(expenses, activityId).reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0)
}

export function activityOptions(days: TripDay[] | undefined) {
  return (days || []).flatMap((day, index) => (day.activities || []).map(activity => ({
    id: activity.id,
    dayId: day.id,
    date: day.date || '',
    label: `Ngày ${index + 1}${activity.title ? ` · ${activity.title}` : ''}`,
  })))
}

export type ActivitySpendDraft = {
  amountText: string
  payerId: string
  participantMode: 'all' | 'selected'
  participantIds: string[]
}

export type SpendIntent =
  | { action: 'none' }
  | { action: 'unlink'; expense: Expense }
  | { action: 'save'; id?: string; draft: ExpenseDraft }

export function activitySpendIntent(
  expenses: Expense[] | undefined,
  members: { id: string }[] | undefined,
  input: {
    activityId: string
    title: string
    date: string | null
    time: string
    spend: ActivitySpendDraft
  },
): SpendIntent {
  const amount = parseOptionalAmount(input.spend.amountText)
  const linked = expensesForActivity(expenses, input.activityId)
  if (amount == null) {
    const existing = linked[0]
    return existing ? { action: 'unlink', expense: existing } : { action: 'none' }
  }
  const people = members || []
  if (!people.some(member => member.id === input.spend.payerId)) throw new Error('missingPayer')
  const mode = input.spend.participantMode === 'selected' ? 'selected' : 'all'
  const ids = mode === 'selected' ? [...input.spend.participantIds].map(String) : []
  if ((mode === 'all' && !people.length) || (mode === 'selected' && !ids.length)) {
    throw new Error('missingParticipants')
  }
  if (ids.some(id => !people.some(person => person.id === id))) throw new Error('missingParticipants')
  const existing = linked[0]
  const title = existing && existing.title && existing.title !== input.title ? existing.title : input.title
  return {
    action: 'save',
    id: existing?.id,
    draft: {
      title: title.slice(0, 120),
      amount: String(amount),
      date: input.date || existing?.date || null,
      time: input.time || existing?.time || '',
      payerId: input.spend.payerId,
      splitMode: mode,
      participantIds: ids,
      notes: existing?.notes ?? '',
      activityId: input.activityId,
    },
  }
}
