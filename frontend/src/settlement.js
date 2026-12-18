export function calculateSettlement(trip) {
  const data = trip.settlement || { people: [], expenses: {}, deposits: [] }
  const current = trip.people || []
  const known = new Map([...(data.people || []), ...current].map(person => [person.id, person]))
  const totals = new Map(current.map(person => [person.id, { id: person.id, name: person.name, spent: 0n, contributed: 0n }]))
  const issues = new Set()
  const rowFor = id => {
    const person = known.get(id)
    if (!person) { issues.add('identity'); return null }
    if (!totals.has(id)) totals.set(id, { id, name: person.name, spent: 0n, contributed: 0n })
    return totals.get(id)
  }
  for (const expense of trip.expenses || []) {
    const selection = data.expenses?.[expense.id]
    const ids = selection?.mode === 'selected' ? selection.participantIds : current.map(person => person.id)
    const unique = [...new Set(ids || [])].sort()
    if (!unique.length) { issues.add('participants'); continue }
    const rows = unique.map(rowFor)
    if (rows.some(row => !row)) continue
    const amount = BigInt(expense.amount)
    const count = BigInt(rows.length)
    rows.forEach((row, index) => { row.spent += amount / count + (BigInt(index) < amount % count ? 1n : 0n) })
  }
  let initial = 0n
  let additional = 0n
  const fundEntries = new Map((trip.fund?.contributions || []).map(item => [item.id, BigInt(item.amount)]))
  const attributedEntries = new Set()
  for (const deposit of data.deposits || []) {
    const amount = BigInt(deposit.amount)
    const row = rowFor(deposit.personId)
    if (row) row.contributed += amount
    if (deposit.kind === 'initial') initial += amount
    else if (deposit.kind === 'additional') {
      additional += amount
      if (fundEntries.get(deposit.id) !== amount || attributedEntries.has(deposit.id)) issues.add('unattributed')
      attributedEntries.add(deposit.id)
    }
    else issues.add('unattributed')
  }
  const fundInitial = BigInt(trip.fund?.initial || 0)
  const fundAdditional = (trip.fund?.contributions || []).reduce((sum, item) => sum + BigInt(item.amount), 0n)
  if (fundInitial !== initial || fundAdditional !== additional) issues.add('unattributed')
  return { rows: [...totals.values()].sort((a, b) => a.id.localeCompare(b.id)).map(row => ({ ...row, balance: row.contributed - row.spent })), issues: [...issues] }
}

export function prepareSettlement(trip) {
  const old = trip.settlement || { version: 1, people: [], expenses: {}, deposits: [] }
  const people = new Map((old.people || []).map(person => [person.id, person]))
  for (const person of trip.people || []) people.set(person.id, { id: person.id, name: person.name })
  return { version: 1, people: [...people.values()], expenses: old.expenses || {}, deposits: old.deposits || [] }
}

export function validateSettlementTransition(previous, candidate) {
  const before = previous.settlement
  const data = candidate.settlement
  const effectiveFund = Object.hasOwn(candidate, 'fund') ? candidate.fund : previous.fund
  if (previous.fund) {
    if (!effectiveFund || !Array.isArray(effectiveFund.contributions)) throw new Error('Không thể xóa quỹ hiện có.')
    const removedDeposits = (before?.deposits || []).filter(entry => !(data?.deposits || []).some(item => item.id === entry.id))
    const removedIds = new Set(removedDeposits.filter(entry => entry.kind === 'additional').map(entry => entry.id))
    const previousIds = (previous.fund.contributions || []).filter(entry => !removedIds.has(entry.id)).map(entry => entry.id)
    if (previousIds.some((id, index) => effectiveFund.contributions[index]?.id !== id) || effectiveFund.contributions.some(entry => removedIds.has(entry.id))) throw new Error('Không thể xóa hoặc đổi thứ tự các khoản thêm vào quỹ.')
    const removedInitial = removedDeposits.filter(entry => entry.kind === 'initial').reduce((sum, entry) => sum + BigInt(entry.amount), 0n)
    if (removedInitial && BigInt(previous.fund.initial) - BigInt(effectiveFund.initial) !== removedInitial) throw new Error('Khoản đóng góp đã xóa không khớp với quỹ.')
  }
  if (!data) {
    if (before) throw new Error('Dữ liệu quyết toán bị thiếu. Hãy tải lại trang.')
    return
  }
  if (data.version !== 1 || !Array.isArray(data.people) || !Array.isArray(data.deposits) || !data.expenses || typeof data.expenses !== 'object' || Array.isArray(data.expenses)) throw new Error('Dữ liệu quyết toán không hợp lệ.')
  const oldMembers = new Set((previous.people || []).map(person => person.id))
  const members = new Set((candidate.people || []).map(person => person.id))
  const candidateExpenseIds = new Set((candidate.expenses || []).map(expense => expense.id))
  const oldExpenseIds = new Set((previous.expenses || []).map(expense => expense.id))
  const removedPeople = [...oldMembers].some(id => !members.has(id))
  const addedPeople = [...members].some(id => !oldMembers.has(id))
  const removedExpenses = [...oldExpenseIds].some(id => !candidateExpenseIds.has(id))
  const addedExpenses = [...candidateExpenseIds].some(id => !oldExpenseIds.has(id))
  if (before && ((removedPeople && (addedPeople || removedExpenses)) || (removedExpenses && (!oldMembers.size || addedPeople || addedExpenses)))) throw new Error('Không thể thay thế thành viên hoặc xóa chi phí khi không còn thành viên và đã có quyết toán.')
  const people = new Set(data.people.map(person => person.id))
  const allowedPeople = new Set([...members, ...(before?.people || []).map(person => person.id)])
  if (people.size !== data.people.length || data.people.some(person => !person || !allowedPeople.has(person.id) || typeof person.name !== 'string' || !person.name.trim()) || (before?.people || []).some(person => !people.has(person.id))) throw new Error('Lịch sử thành viên không hợp lệ.')
  const expenses = new Set((candidate.expenses || []).map(expense => expense.id))
  if (before && Object.keys(before.expenses).some(id => expenses.has(id) && !Object.hasOwn(data.expenses, id))) throw new Error('Không thể xóa lựa chọn người tham gia của khoản chi.')
  for (const [id, choice] of Object.entries(data.expenses)) {
    if (!expenses.has(id) || !choice || !['all', 'selected'].includes(choice.mode) || !Array.isArray(choice.participantIds) || (choice.mode === 'selected' && !choice.participantIds.length) || new Set(choice.participantIds).size !== choice.participantIds.length || choice.participantIds.some(personId => !people.has(personId)) || (choice.payerId && !people.has(choice.payerId))) throw new Error('Người tham gia không hợp lệ.')
  }
  const deposits = new Set()
  for (const entry of data.deposits) {
    if (!entry || !entry.id || deposits.has(entry.id) || !people.has(entry.personId) || !Number.isSafeInteger(entry.amount) || entry.amount < 1 || !['initial', 'additional'].includes(entry.kind)) throw new Error('Đóng góp không hợp lệ.')
    deposits.add(entry.id)
  }
  let initial = 0n
  const additions = new Map((effectiveFund?.contributions || []).map(entry => [entry.id, entry.amount]))
  for (const entry of data.deposits) {
    if (entry.kind === 'initial') initial += BigInt(entry.amount)
    else if (additions.get(entry.id) !== entry.amount) throw new Error('Đóng góp không khớp với quỹ.')
  }
  if (initial > BigInt(effectiveFund?.initial || 0)) throw new Error('Đóng góp ban đầu vượt quá quỹ.')
}
