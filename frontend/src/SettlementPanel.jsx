import { PilotField } from './components/PilotField.jsx'
import { Input } from './components/ui/input'
import Icon from './Icons.jsx'
import { EditorForm, FieldGroup, MoreMenu } from './ui.jsx'
import NumberInput, { parseNumberInput } from './NumberInput.jsx'
import { calculateSettlement, prepareSettlement } from './settlement.js'
import { formatDate, formatMoney, newId } from './model.js'

export function openContributionDialog({ trip, save, modal }, existing = null) {
    const data = prepareSettlement(trip)
    const availablePeople = [...trip.people, ...data.people.filter(person => person.id === existing?.personId && !trip.people.some(current => current.id === person.id))]
    modal.open(existing ? 'Sửa đóng góp' : 'Thêm đóng góp', <EditorForm close={modal.close} submitLabel={existing ? 'Lưu' : 'Thêm đóng góp'} onSave={async form => {
      const personId = String(form.get('personId') || '')
      const amount = parseNumberInput(form.get('amount'))
      const kind = existing?.kind || String(form.get('kind') || '')
      const date = String(form.get('date') || '')
      if (!availablePeople.some(person => person.id === personId)) throw new Error('Chọn thành viên đóng góp.')
      if (!Number.isSafeInteger(amount) || amount < 1) throw new Error('Nhập số tiền nguyên dương bằng VND.')
      if (!['initial', 'additional'].includes(kind)) throw new Error('Chọn loại đóng góp.')
      const id = existing?.id || newId()
      const fund = trip.fund || { initial: 0, contributions: [] }
      const initial = kind === 'initial' ? fund.initial - (existing?.amount || 0) + amount : fund.initial
      if (!Number.isSafeInteger(initial)) throw new Error('Số tiền vượt quá giới hạn cho phép.')
      const additions = fund.contributions || []
      const nextAdditions = kind !== 'additional' ? additions : existing ? additions.map(item => item.id === id ? { ...item, amount, date } : item) : [...additions, { id, amount, date }]
      const nextFund = { ...fund, initial, contributions: nextAdditions }
      const record = { id, personId, amount, kind, date }
      const settlement = { ...data, deposits: existing ? data.deposits.map(item => item.id === id ? record : item) : [...data.deposits, record] }
      await save({ ...trip, fund: nextFund, settlement }, 'Đã thêm đóng góp.', { strictRevision: true, conflictMessage: 'Chuyến đi đã thay đổi. Kiểm tra lại đóng góp trước khi lưu.' })
    }}>
    <FieldGroup title="AI">
      <PilotField label="Thành viên" required><select name="personId" defaultValue={existing?.personId || ''} required><option value="" disabled>Chọn thành viên</option>{availablePeople.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></PilotField>
    </FieldGroup>
    <FieldGroup title="GÌ">
      <PilotField label="Số tiền (VND)" required><NumberInput name="amount" defaultValue={existing?.amount ?? ''} required /></PilotField>
      {!existing && <PilotField label="Loại đóng góp"><select name="kind" defaultValue="initial"><option value="initial">Quỹ ban đầu</option><option value="additional">Đóng góp thêm</option></select></PilotField>}
    </FieldGroup>
    <FieldGroup title="KHI NÀO">
      <PilotField label="Ngày" optional><Input type="date" name="date" defaultValue={existing?.date || ''} max="9999-12-31" /></PilotField>
    </FieldGroup>
    </EditorForm>)
  }

export default function SettlementPanel({ trip, editable, busy, save, modal, showResult = false }) {
  const data = prepareSettlement(trip)
  const result = calculateSettlement({ ...trip, settlement: data })
  const depositGroups = data.deposits.reduce((groups, deposit) => {
    let group = groups.find(item => item.personId === deposit.personId)
    if (!group) {
      group = { personId: deposit.personId, deposits: [] }
      groups.push(group)
    }
    group.deposits.push(deposit)
    return groups
  }, [])
  const addDeposit = existing => openContributionDialog({ trip, save, modal }, existing)
  function removeDeposit(deposit) {
    const name = data.people.find(person => person.id === deposit.personId)?.name || 'thành viên'
    modal.open('Xóa đóng góp?', <EditorForm close={modal.close} submitLabel="Xóa đóng góp" onSave={() => {
      const fund = trip.fund || { initial: 0, contributions: [] }
      const nextFund = { ...fund, initial: deposit.kind === 'initial' ? fund.initial - deposit.amount : fund.initial,
        contributions: deposit.kind === 'additional' ? fund.contributions.filter(item => item.id !== deposit.id) : fund.contributions }
      return save({ ...trip, fund: nextFund, settlement: { ...data, deposits: data.deposits.filter(item => item.id !== deposit.id) } }, 'Đã xóa đóng góp.', { strictRevision: true, conflictMessage: 'Chuyến đi đã thay đổi. Kiểm tra lại đóng góp trước khi lưu.' })
    }} />, `Xóa đóng góp ${formatMoney(deposit.amount)} của ${name}?`)
  }
  return <section className="settlement-panel" aria-label="Đóng góp và quyết toán">
    <div className="fund-card-heading"><h3>Đóng góp của thành viên</h3></div>
    {!trip.people.length && <p>Thêm thành viên trước khi ghi đóng góp.</p>}
    {depositGroups.length ? <div className="settlement-table-wrap"><table className="settlement-table settlement-contribution-table">
      <thead><tr><th scope="col">#</th><th scope="col">Thành viên</th><th scope="col">Số tiền</th><th scope="col">Loại đóng góp</th><th scope="col">Ngày đóng góp</th>{editable && <th scope="col">Thao tác</th>}</tr></thead>
      <tbody>{depositGroups.flatMap(group => group.deposits).map((deposit, index) => {
        const name = data.people.find(person => person.id === deposit.personId)?.name || 'Không rõ thành viên'
        return <tr key={deposit.id}>
          <td className="settlement-row-number">{index + 1}</td>
          <td data-label="Thành viên"><span className="settlement-person"><span className="settlement-avatar" aria-hidden="true">{Array.from(name)[0]?.toLocaleUpperCase()}</span><strong>{name}</strong></span></td>
          <td data-label="Số tiền"><strong className="settlement-deposit-amount">{formatMoney(deposit.amount)}</strong></td>
          <td data-label="Loại đóng góp">{deposit.kind === 'initial' ? 'Ban đầu' : 'Thêm'}</td>
          <td data-label="Ngày đóng góp">{deposit.date ? <time dateTime={deposit.date}>{formatDate(deposit.date)}</time> : '—'}</td>
          {editable && <td className="settlement-action-cell"><div className="settlement-actions"><div className="settlement-actions-desktop"><button type="button" className="button button-small" disabled={busy} onClick={() => addDeposit(deposit)} aria-label={`Sửa đóng góp của ${name}`}><Icon name="edit" /></button><button type="button" className="button button-small" disabled={busy} onClick={() => removeDeposit(deposit)} aria-label={`Xóa đóng góp của ${name}`}><Icon name="delete" /></button></div><MoreMenu className="settlement-actions-mobile"><summary className="button button-small more-button" aria-label={`Tùy chọn đóng góp của ${name}`}><Icon name="caretSquare" /></summary><div className="section-more-menu" onClick={event => { if (event.target.closest('button')) event.currentTarget.parentElement.open = false }}><button type="button" className="button button-small" disabled={busy} onClick={() => addDeposit(deposit)} aria-label={`Sửa đóng góp của ${name}`}><Icon name="edit" />Sửa</button><button type="button" className="button button-small" disabled={busy} onClick={() => removeDeposit(deposit)} aria-label={`Xóa đóng góp của ${name}`}><Icon name="delete" />Xóa</button></div></MoreMenu></div></td>}
        </tr>
      })}</tbody>
    </table></div> : <p>Chưa có đóng góp theo thành viên.</p>}
    {showResult && <div className="settlement-results" aria-live="polite"><h3>Kết quả quyết toán</h3>
      {result.issues.length ? <p role="alert">Chưa thể quyết toán đầy đủ. Kiểm tra khoản chi thiếu người tham gia, thành viên đã mất hoặc số tiền quỹ chưa xác định người đóng góp.</p>
        : <div className="settlement-table-wrap"><table className="settlement-table settlement-result-table"><thead><tr><th scope="col">Thành viên</th><th scope="col">Đã góp</th><th scope="col">Phần chi</th><th scope="col">Kết quả</th></tr></thead><tbody>{result.rows.map(row => <tr key={row.id}>
          <td data-label="Thành viên"><span className="settlement-person"><span className="settlement-avatar" aria-hidden="true">{Array.from(row.name)[0]?.toLocaleUpperCase()}</span><strong>{row.name}</strong></span></td>
          <td data-label="Đã góp">{formatMoney(row.contributed)}</td><td data-label="Phần chi">{formatMoney(row.spent)}</td>
          <td data-label="Kết quả"><span className={`settlement-result-balance${row.balance < 0n ? ' settlement-result-negative' : row.balance > 0n ? ' settlement-result-positive' : ''}`}><span>{row.balance > 0n ? 'Chủ quỹ trả lại' : row.balance < 0n ? 'Còn phải góp' : 'Cân bằng'}</span>{row.balance !== 0n && <strong>{formatMoney(row.balance < 0n ? -row.balance : row.balance)}</strong>}</span></td>
        </tr>)}</tbody></table></div>}
    </div>}
  </section>
}
