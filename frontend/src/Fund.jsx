import { EditorForm, Field, FieldGroup } from './ui.jsx'
import { formatDate, formatMoney, newId } from './model.js'
import NumberInput, { parseNumberInput } from './NumberInput.jsx'
import Icon from './Icons.jsx'

function readAmount(value, allowZero) {
  const raw = String(value ?? '').trim()
  const amount = parseNumberInput(raw)
  if (!Number.isFinite(amount)) throw new Error('Nhập số tiền nguyên bằng VND.')
  if (!Number.isSafeInteger(amount) || amount < (allowZero ? 0 : 1)) throw new Error(allowZero ? 'Nhập số tiền nguyên không âm bằng VND.' : 'Nhập số tiền nguyên dương bằng VND.')
  return amount
}

function today() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

export function fundTotals(fund, expenses) {
  const initial = BigInt(fund.initial)
  const contributions = (fund.contributions || []).reduce((sum, item) => sum + BigInt(item.amount), 0n)
  const spending = expenses.reduce((sum, item) => sum + BigInt(item.amount), 0n)
  return { initial, contributions, spending, balance: initial + contributions - spending }
}

export default function Fund({ trip, editable, busy, save, modal, onCreateContribution }) {
  const fund = trip.fund
  function openAmount() {
    const initial = !fund
    modal.open(initial ? 'Tạo quỹ chuyến đi' : 'Thêm tiền vào quỹ', <EditorForm close={modal.close} submitLabel={initial ? 'Tạo quỹ' : 'Thêm tiền'} onSave={data => {
      const amount = readAmount(data.get('amount'), initial)
      const nextFund = initial ? { initial: amount, contributions: [] } : { ...fund, contributions: [...(fund.contributions || []), { id: newId(), amount, date: data.get('date') }] }
      return save({ ...trip, fund: nextFund }, initial ? 'Đã tạo quỹ chuyến đi.' : 'Đã thêm tiền vào quỹ.', { strictRevision: true, conflictMessage: 'Chuyến đi đã thay đổi. Đóng hộp thoại và kiểm tra lại quỹ trước khi lưu.' })
    }}>
      <FieldGroup title="GÌ">
        <Field label={initial ? 'Số tiền ban đầu (VND)' : 'Số tiền thêm (VND)'} required><NumberInput name="amount" required /></Field>
      </FieldGroup>
      {!initial && <FieldGroup title="KHI NÀO"><Field label="Ngày thêm tiền" required><input name="date" type="date" defaultValue={today()} max="9999-12-31" required /></Field></FieldGroup>}
      {initial && <p className="field-help">Tất cả khoản chi, bao gồm khoản đã có, được trừ khỏi quỹ.</p>}
    </EditorForm>)
  }
  function editAmount(entry) {
    const initial = !entry
    modal.open(initial ? 'Sửa quỹ ban đầu' : 'Sửa khoản tiền đã thêm', <EditorForm close={modal.close} submitLabel="Lưu" onSave={data => {
      const amount = readAmount(data.get('amount'), initial)
      const nextFund = initial ? { ...fund, initial: amount } : { ...fund, contributions: fund.contributions.map(item => item.id === entry.id ? { ...item, amount, date: data.get('date') || '' } : item) }
      return save({ ...trip, fund: nextFund }, 'Đã cập nhật quỹ chuyến đi.', { strictRevision: true, conflictMessage: 'Chuyến đi đã thay đổi. Đóng hộp thoại và kiểm tra lại quỹ trước khi lưu.' })
    }}>
      <FieldGroup title="GÌ">
        <Field label={initial ? 'Số tiền ban đầu (VND)' : 'Số tiền thêm (VND)'} required><NumberInput name="amount" defaultValue={initial ? fund.initial : entry.amount} required /></Field>
      </FieldGroup>
      {!initial && <FieldGroup title="KHI NÀO"><Field label="Ngày thêm tiền" optional><input name="date" type="date" defaultValue={entry.date || ''} max="9999-12-31" /></Field></FieldGroup>}
    </EditorForm>)
  }
  function editContributions() {
    modal.open('Sửa khoản tiền đã thêm', <div className="fund-contributions"><ul>{fund.contributions.map((item, index) => <li key={item.id}><span>{formatMoney(item.amount)} · {item.date ? formatDate(item.date) : 'Chưa có ngày'}</span><button type="button" className="button button-small fund-edit" disabled={busy} aria-label={`Sửa khoản thêm ${index + 1}`} onClick={() => editAmount(item)}><Icon name="edit" /></button></li>)}</ul></div>)
  }
  const totals = fund ? fundTotals(fund, trip.expenses || []) : null
  return <section className="fund-card" aria-labelledby="fund-title">
    <div className="fund-card-heading"><div><h3 id="fund-title">Quỹ chuyến đi</h3>{!fund && <p>Khởi tạo quỹ để theo dõi số dư sau các khoản chi.</p>}</div>
      {editable && <button type="button" className="button button-small" disabled={busy} onClick={!fund && onCreateContribution ? onCreateContribution : openAmount}><Icon name="add" />{fund ? 'Thêm tiền' : 'Tạo quỹ'}</button>}</div>
    {totals && <div className="fund-values" aria-live="polite">
      <div className="fund-stat"><span className="fund-stat-icon"><Icon name="people" /></span><div className="fund-stat-content"><span>Quỹ ban đầu</span><div className="fund-initial-value"><strong>{formatMoney(totals.initial)}</strong>{editable && <button type="button" className="button button-small fund-edit" disabled={busy} aria-label="Sửa quỹ ban đầu" onClick={() => editAmount(null)}><Icon name="edit" /></button>}</div></div></div>
      <div className="fund-stat"><span className="fund-stat-icon"><Icon name="add" /></span><div className="fund-stat-content"><span>Đã thêm</span><div className="fund-initial-value"><strong>{formatMoney(totals.contributions)}</strong>{editable && fund.contributions?.length > 0 && <button type="button" className="button button-small fund-edit" disabled={busy} aria-label="Sửa khoản tiền đã thêm" onClick={editContributions}><Icon name="edit" /></button>}</div></div></div>
      <div className="fund-stat"><span className="fund-stat-icon"><Icon name="expenses" /></span><div className="fund-stat-content"><span>Đã chi</span><strong>{formatMoney(totals.spending)}</strong></div></div>
      <div className={`fund-stat fund-balance${totals.balance < 0n ? ' fund-balance-negative' : ''}`}><span className="fund-stat-icon"><Icon name="expenses" /></span><div className="fund-stat-content"><span>Số dư hiện tại</span><strong className={totals.balance < 0n ? 'fund-negative' : ''}>{formatMoney(totals.balance)}</strong></div></div>
    </div>}
  </section>
}
