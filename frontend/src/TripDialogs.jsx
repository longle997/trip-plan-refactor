import { useState } from 'react'
import { EditorForm, Field } from './ui.jsx'
import { newId, removeSection, restoreSection } from './model.js'
import { demo, signUp, resendVerification, requestPasswordReset } from './service.js'
import Icon from './Icons.jsx'

export const standardSections = [
  ['itinerary', '▦', 'Lịch trình'], ['people', '♧', 'Thành viên'], ['expenses', '◉', 'Chi phí'],
  ['hotel', '⌂', 'Khách sạn'], ['transit', '↔', 'Di chuyển'], ['favourite', '☆', 'Yêu thích'],
]

export function sectionList(trip) {
  const all = [...standardSections, ...trip.customSections.map(section => [section.id, '▤', section.name])]
  const order = trip.sectionOrder || all.map(([id]) => id)
  return all.filter(([id]) => order.includes(id)).sort((first, second) => {
    return order.indexOf(first[0]) - order.indexOf(second[0])
  })
}

export function CreateForm({ close, onCreate }) {
  const [mode, setMode] = useState('parts')
  return <EditorForm close={close} submitLabel="Tạo chuyến đi" onSave={data => {
    const title = data.get('title').trim()
    if (!title) throw new Error('Nhập tên chuyến đi.')
    return onCreate({ title, mode, date: data.get('date') })
  }}>
    <Field label="Tên chuyến đi"><input name="title" maxLength="100" placeholder="Ví dụ: Một tuần ở Kyoto" required /></Field>
    <div className="field">
      <span>Kiểu lịch trình</span>
      <div className="choice-row" role="group" aria-label="Kiểu lịch trình">
        {[['parts', 'Sáng · Chiều · Tối', 'Theo buổi'], ['hourly', 'Theo giờ', 'Thêm khung giờ khi cần']].map(([value, label, detail]) =>
          <button className={`choice${mode === value ? ' selected' : ''}`} key={value} type="button" aria-pressed={mode === value} onClick={() => setMode(value)}>
            <strong>{label}</strong><span>{detail}</span>
          </button>)}
      </div>
    </div>
    <Field label="Ngày bắt đầu (không bắt buộc)"><input name="date" type="date" max="9999-12-31" /></Field>
  </EditorForm>
}

export function SignInForm({ close, onSignIn }) {
  const [mode, setMode] = useState('signin')
  const [notice, setNotice] = useState('')
  return <EditorForm className="auth-form" onCancel={close} cancelIcon="close" submitIcon={mode === 'signup' ? 'userAdd' : mode === 'resend' || mode === 'reset' ? 'mail' : 'login'} submitLabel={demo ? 'Đăng nhập bản thử' : mode === 'signup' ? 'Đăng ký' : mode === 'resend' || mode === 'reset' ? 'Gửi email' : 'Đăng nhập'} onSave={async data => {
    const email = data.get('email')
    if (mode === 'signup') { await signUp(email, data.get('password'), data.get('name')); setNotice('Kiểm tra email để xác nhận tài khoản trước khi đăng nhập.') }
    else if (mode === 'resend') { await resendVerification(email); setNotice('Nếu tài khoản cần xác nhận, email xác nhận đã được gửi.') }
    else if (mode === 'reset') { await requestPasswordReset(email); setNotice('Nếu tài khoản tồn tại, hãy kiểm tra email để đặt mật khẩu.') }
    else await onSignIn(email, data.get('password'))
  }}>
    {!demo && mode === 'signup' && <Field label="Tên"><input name="name" autoComplete="name" maxLength={120} required /></Field>}
    <Field label="Email"><input name="email" type="email" autoComplete="email" required defaultValue={demo ? 'demo@tripplan.example' : ''} /></Field>
    {!demo && !['resend', 'reset'].includes(mode) && <Field label="Mật khẩu"><input name="password" type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} required minLength={6} /></Field>}
    {!demo && <div className="auth-options">
      <button type="button" className="auth-option auth-option-primary" onClick={() => { setMode(mode === 'signup' ? 'signin' : 'signup'); setNotice('') }}><Icon name={mode === 'signup' ? 'login' : 'userAdd'} />{mode === 'signup' ? 'Đã có tài khoản? Đăng nhập' : 'Tạo tài khoản'}</button>
      <div className="auth-help-actions">
        <button type="button" className="auth-option" onClick={() => { setMode(mode === 'reset' ? 'signin' : 'reset'); setNotice('') }}><Icon name={mode === 'reset' ? 'login' : 'key'} />{mode === 'reset' ? 'Quay lại đăng nhập' : 'Quên hoặc tạo mật khẩu'}</button>
        <button type="button" className="auth-option" onClick={() => { setMode('resend'); setNotice('') }}><Icon name="mail" />Gửi lại email xác nhận</button>
      </div>
    </div>}
    {notice && <p className="notice" role="status">{notice}</p>}
    {demo && <p className="field-help">Dùng demo@tripplan.example để mở chuyến đi mẫu với quyền chủ chuyến đi.</p>}
  </EditorForm>
}

export function preserveIssuedShareKey(previous, next) {
  if (previous.role !== 'owner' || next.role !== 'owner' || previous.trip.id !== next.trip.id) return next
  return { ...next, trip: { ...next.trip, shareKey: next.trip.shareKey || previous.trip.shareKey } }
}

export function SharePanel({ initial, keyFromLink, onRotate, onMember, makeLink, verifyLink }) {
  const [record, setRecord] = useState(initial)
  const [rotating, setRotating] = useState(false)
  const [managing, setManaging] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const { trip, role } = record
  const link = makeLink(trip.id, trip.shareKey || keyFromLink)
  async function copy() {
    setError('')
    setNotice('')
    try {
      await verifyLink(trip.shareKey || keyFromLink)
    } catch (failure) {
      setError(failure.message)
      return
    }
    try {
      await navigator.clipboard.writeText(link)
      setNotice('Đã sao chép liên kết chỉ xem.')
    } catch {
      setError('Chọn liên kết rồi sao chép thủ công.')
    }
  }
  async function changeMember(email, remove) {
    setError('')
    try {
      const next = await onMember(trip, email, remove)
      setRecord(previous => preserveIssuedShareKey(previous, next))
    } catch (failure) {
      setError(failure.message)
      throw failure
    }
  }
  return <>
    <p className="modal-copy">Ai có liên kết đều có thể xem chuyến đi. Người được cấp quyền chỉnh sửa có thể chỉnh sửa và bình chọn.</p>
    {link && <div className="share-url"><code>{link}</code><button type="button" className="button button-primary button-small" onClick={copy}>Sao chép liên kết</button></div>}
    {!link && role === 'owner' && <p className="field-help">Liên kết trước không thể hiển thị lại. Tạo liên kết mới sẽ làm liên kết trước hết hiệu lực.</p>}
    {notice && <p className="field-help" role="status">{notice}</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {role === 'owner' && <>
      <div className="modal-actions share-actions">
        <button type="button" className="button button-small" aria-expanded={rotating} onClick={() => setRotating(value => !value)}>{link ? 'Đổi liên kết' : 'Tạo liên kết mới'}</button>
        <button type="button" className="button button-small" aria-expanded={managing} onClick={() => setManaging(value => !value)}>Quản lý quyền truy cập</button>
      </div>
      {rotating && <div className="notice">
        <p>Liên kết chỉ xem hiện tại sẽ hết hiệu lực. Quyền của thành viên được giữ nguyên.</p>
        <EditorForm submitLabel="Xác nhận đổi liên kết" close={() => setRotating(false)} onSave={async () => {
          setRecord(await onRotate(trip))
          setNotice('Đã đổi liên kết.')
        }} />
      </div>}
      {managing && <>
        <ul className="member-list">
          {(trip.members || []).map(email => <li key={email}>
            <span>{email}</span><button type="button" className="button button-small button-danger" onClick={() => { changeMember(email, true).catch(() => {}) }}>Gỡ quyền</button>
          </li>)}
        </ul>
      </>}
    </>}
  </>
}

export function AddSection({ trip, save, selectSection, close }) {
  const [error, setError] = useState('')
  return <>
    <div className="preset-list">
      {standardSections.slice(1).map(([id, icon, name]) => <button className="preset" type="button" key={id}
        onClick={async () => {
          try {
            if (!(trip.sectionOrder || standardSections.map(([key]) => key)).includes(id)) {
              await save(restoreSection(trip, id), 'Đã thêm mục.')
            }
            close()
            selectSection(id)
          } catch (error) {
            // Keep the dialog open so the user can retry.
            setError(error.message)
          }
        }}><Icon name={id} className="nav-icon" /><strong>{name}</strong></button>)}
    </div>
    {error && <p className="form-error" role="alert">{error}</p>}
    <EditorForm close={close} submitLabel="Thêm mục trống" onSave={async data => {
      const name = data.get('name').trim()
      if (!name) throw new Error('Nhập tên mục mới.')
      const section = { id: newId(), name, rows: [] }
      await save({
        ...trip, customSections: [...trip.customSections, section],
        sectionOrder: [...sectionList(trip).map(([id]) => id), section.id],
      }, 'Đã thêm mục.')
      selectSection(section.id)
    }}>
      <Field label="Tên mục trống" required><input name="name" maxLength="60" required /></Field>
    </EditorForm>
  </>
}

export function ManageSections({ trip, save, close, selectSection }) {
  const sections = sectionList(trip)
  const [selected, setSelected] = useState(sections[0][0])
  const [removing, setRemoving] = useState(false)
  const custom = trip.customSections.find(section => section.id === selected)
  return <EditorForm close={close} onSave={async data => {
    const order = sections.map(([id]) => id).filter(id => id !== selected)
    if (selected !== 'itinerary' && removing) {
      await save(removeSection(trip, selected), 'Đã xóa mục.')
      selectSection('itinerary')
      return
    }
    const name = custom ? data.get('name').trim() : ''
    if (custom && !name) throw new Error('Nhập tên mục.')
    order.splice(Number(data.get('position')) - 1, 0, selected)
    return save({
      ...trip, sectionOrder: order,
      customSections: trip.customSections.map(section => section.id === selected ? { ...section, name } : section),
    }, 'Đã cập nhật các mục.')
  }} submitLabel={removing ? 'Xác nhận xóa mục' : 'Lưu các mục'}>
    <Field label="Mục"><select value={selected} onChange={event => { setSelected(event.target.value); setRemoving(false) }}>
      {sections.map(([id, , name]) => <option key={id} value={id}>{name}</option>)}
    </select></Field>
    <div key={selected}>
      {custom && <Field label="Tên mục"><input name="name" defaultValue={custom.name} maxLength="60" required /></Field>}
      <Field label="Vị trí"><select name="position" defaultValue={sections.findIndex(([id]) => id === selected) + 1}>
        {sections.map(([id], index) => <option key={id} value={index + 1}>{index + 1}</option>)}
      </select></Field>
      {selected === 'expenses' && trip.fund && removing && <p className="field-help">Xóa chi phí sẽ thay đổi số dư quỹ; quỹ được giữ lại khi thêm lại mục chi phí.</p>}
      {selected !== 'itinerary' && <label className="itinerary-remove-day">
        <input type="checkbox" checked={removing} onChange={event => setRemoving(event.target.checked)} /> Xóa mục và toàn bộ nội dung
      </label>}
    </div>
  </EditorForm>
}
