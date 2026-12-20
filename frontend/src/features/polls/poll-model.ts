import type { PollMember, PollOption } from '../../shared/lib/contracts.ts'

export const pollCategories = ['activity', 'hotel', 'transit', 'rentalVehicles'] as const

export function makePollOptions(text: string, existing: PollOption[], newId: () => string): PollOption[] | null {
  const names = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  if (names.length < 2 || names.length > 100 || names.some(name => Array.from(name).length > 120 || name.includes('\0'))) return null
  const unique = new Set(names.map(name => name.toLocaleLowerCase('vi-VN')))
  if (unique.size !== names.length) return null
  const ids = new Map(existing.map(option => [option.name, option.id]))
  return names.map(name => ({ name, id: ids.get(name) ?? newId() }))
}

export function pollResults(options: PollOption[], members: Pick<PollMember, 'optionId'>[]) {
  const counts = new Map(options.map(option => [option.id, 0]))
  let voted = 0
  for (const { optionId } of members) {
    if (optionId !== null) {
      voted += 1
      if (counts.has(optionId)) counts.set(optionId, counts.get(optionId)! + 1)
    }
  }
  const maximum = Math.max(0, ...counts.values())
  return { voted, options: options.map(option => {
    const count = counts.get(option.id) ?? 0
    return { ...option, count, percent: voted ? Math.round(count / voted * 100) : 0, leading: count > 0 && count === maximum }
  }) }
}

export function memberLabels(members: Pick<PollMember, 'id' | 'name' | 'role'>[], owner: string, editor: string) {
  let editorNumber = 0
  return new Map(members.map(member => {
    if (member.role === 'editor') editorNumber += 1
    return [member.id, member.name?.trim() || (member.role === 'owner' ? owner : editor + ' ' + editorNumber)]
  }))
}
