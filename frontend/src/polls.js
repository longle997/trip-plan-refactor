export const pollCategories = { activity: 'Hoạt động', hotel: 'Khách sạn', transit: 'Phương tiện', rentalVehicles: 'Xe thuê' }

export function validatePollDraft(draft) {
  const title = String(draft.title || '').trim()
  if (!title || title.length > 120) throw new Error('Nhập tên bình chọn (tối đa 120 ký tự).')
  if (!Object.hasOwn(pollCategories, draft.category)) throw new Error('Chọn loại bình chọn.')
  const options = (draft.options || []).map(option => ({ ...option, name: String(option.name || '').trim() }))
  if (options.length < 2 || options.length > 100 || options.some(option => !option.name || option.name.length > 120)) throw new Error('Nhập ít nhất hai lựa chọn hợp lệ.')
  if (new Set(options.map(option => option.name.toLocaleLowerCase('vi-VN'))).size !== options.length) throw new Error('Các lựa chọn phải khác nhau.')
  return { title, category: draft.category, options }
}
const completion = members => members.length > 0 && members.every(person => !!person.optionId)
export function syncPollMembers(poll, people, force = false) {
  if (poll.completed && !force) return poll
  const members = people.map(person => ({ id: person.id, name: person.name, ...(person.email ? { email: person.email } : {}), optionId: poll.members.find(member => member.id === person.id)?.optionId || null }))
  return { ...poll, members, completed: completion(members) }
}
export function castPollVote(poll, memberId, optionId) {
  const member = poll.members.find(person => person.id === memberId)
  if (!member || member.optionId || !poll.options.some(option => option.id === optionId)) throw new Error('Lựa chọn không còn hợp lệ hoặc thành viên đã bình chọn.')
  const members = poll.members.map(person => person.id === memberId ? { ...person, optionId } : person)
  return { ...poll, members, optionsLocked: true, completed: completion(members) }
}
export function resetPollVote(poll, memberId, people) {
  if (!poll.members.some(person => person.id === memberId && person.optionId)) throw new Error('Không tìm thấy lượt bình chọn.')
  const next = { ...poll, completed: false, members: poll.members.map(person => person.id === memberId ? { ...person, optionId: null } : person) }
  return syncPollMembers(next, people, true)
}
