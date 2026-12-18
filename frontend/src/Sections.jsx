import { WorkspaceAction, WorkspaceActions, WorkspaceHeading } from './components/WorkspaceActions.jsx'
import { PilotField } from './components/PilotField.jsx'
import { Button } from './components/ui/button'
import { Input } from './components/ui/input'
import Icon, { ColumnLabel } from './Icons.jsx'
import SecureImage from './SecureImage.jsx'
import Fund from './Fund.jsx'
import SettlementPanel, { openContributionDialog } from './SettlementPanel.jsx'
import { prepareSettlement } from './settlement.js'
import NumberInput, { parseNumberInput } from './NumberInput.jsx'
import { Fragment, useId, useState } from 'react'
import { ColumnControls, CustomCells, CustomFields, CustomHeaders, EditorForm, Field, FieldGroup, FilePicker, ImportTrigger, MobileCustomDetails, MoreMenu, RowMoreMenu, RemoveButton, readCustomValues, flashNewRow } from './ui.jsx'
import Favourite from './Favourite.jsx'
import { formatDate, formatMoney, mapUrl, newId } from './model.js'
import { expenseSearchTexts, filterByQuery, SectionSearch, suggestionValues } from './search.js'

const contactField = { name: 'phone', label: 'Số điện thoại', type: 'tel', maxLength: 40, optional: true }
const dateField = { name: 'date', label: 'Ngày', type: 'date', optional: true }
const nameField = { name: 'name', label: 'Tên', required: true, maxLength: 120 }
const transitModes = { Plane: 'Máy bay', Car: 'Ô tô' }
const fieldIcons = { name: 'people', phone: 'phone', amount: 'expenses', payer: 'people', date: 'itinerary', notes: 'custom', mode: 'transit', start: 'clock', arrival: 'clock', pickup: 'pin', location: 'pin', pickupDate: 'itinerary', returnDate: 'itinerary' }
const sectionFields = {
  people: {
    title: 'Thành viên chuyến đi',
    description: 'Danh sách tên và số điện thoại của nhóm.',
    addLabel: 'Thêm thành viên',
    editLabel: 'Sửa thông tin thành viên',
    fields: [nameField, contactField],
    groups: [{ title: 'AI', names: ['name', 'phone'] }],
  },
  expenses: {
    title: 'Chi phí chuyến đi',
    description: 'Ghi lại khoản chi của nhóm và đính kèm ảnh hóa đơn. Mọi khoản chi được ghi bằng đồng Việt Nam.',
    addLabel: 'Thêm khoản chi',
    editLabel: 'Sửa khoản chi',
    fields: [
      { ...nameField, label: 'Nội dung' },
      { name: 'amount', label: 'Số tiền', type: 'number', required: true },
      { name: 'payer', label: 'Người thanh toán', required: true, maxLength: 120 },
      dateField,
      { name: 'time', label: 'Giờ', type: 'time', optional: true },
      { name: 'notes', label: 'Ghi chú', maxLength: 500, optional: true },
    ],
    groups: [
      { title: 'GÌ', names: ['name', 'amount'] },
      { title: 'AI', names: ['payer', 'participants'] },
      { title: 'KHI NÀO', names: ['date', 'time'] },
      { title: 'CHỨNG TỪ', names: ['bill', 'notes'] },
    ],
  },
  transit: {
    title: 'Di chuyển',
    description: 'Lưu giờ khởi hành, điểm đón và số điện thoại liên hệ ở một nơi.',
    addLabel: 'Thêm phương tiện',
    editLabel: 'Sửa phương tiện',
    fields: [
      { name: 'name', label: 'Tên', maxLength: 120 },
      { name: 'mode', label: 'Loại phương tiện', options: transitModes },
      { name: 'start', label: 'Giờ khởi hành', type: 'time', required: true },
      { ...dateField, label: 'Ngày khởi hành' },
      { name: 'arrival', label: 'Giờ đến', type: 'time', optional: true },
      { name: 'arrivalDate', label: 'Ngày đến', type: 'date', optional: true },
      { name: 'pickup', label: 'Điểm đón', required: true, maxLength: 160 },
      contactField,
    ],
    groups: [
      { title: 'XE GÌ', names: ['name', 'mode'] },
      { title: 'KHI NÀO', names: ['start', 'date', 'arrival', 'arrivalDate'] },
      { title: 'Ở ĐÂU', names: ['pickup', 'phone'] },
    ],
  },
  rentalVehicles: {
    title: 'Xe thuê', description: 'Lưu thông tin nhận và trả xe thuê.',
    addLabel: 'Thêm xe thuê', editLabel: 'Sửa xe thuê',
    fields: [
      { ...nameField, label: 'Tên' },
      { name: 'pickupDate', label: 'Ngày nhận xe', type: 'date', optional: true },
      { name: 'returnDate', label: 'Ngày trả xe', type: 'date', optional: true },
      { name: 'location', label: 'Địa điểm', maxLength: 160, optional: true },
      contactField,
    ],
    groups: [
      { title: 'XE GÌ', names: ['name'] },
      { title: 'KHI NÀO', names: ['pickupDate', 'returnDate'] },
      { title: 'Ở ĐÂU', names: ['location', 'phone'] },
    ],
  },
}

const imageTypes = 'image/jpeg,image/png,image/webp,image/gif'

function TextField({ field, value, pilot = false }) {
  const { name, label, type = 'text', required, optional, options, maxLength } = field
  const FormField = pilot ? PilotField : Field
  const TextInput = pilot ? Input : 'input'
  return <FormField label={type === 'number' ? 'Số tiền (VND)' : label} required={required} optional={optional}>
    {options
      ? <select name={name} defaultValue={value}>{Object.entries(options).map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select>
      : type === 'number' ? <NumberInput name={name} defaultValue={value ?? ''} required={required} />
        : <TextInput name={name} type={type} defaultValue={value ?? ''} required={required} maxLength={maxLength}
          max={type === 'date' ? '9999-12-31' : undefined} />}
  </FormField>
}

function AddMemberForm({ role, people, columns, close, onGuest, onEditor }) {
  const [kind, setKind] = useState('guest')
  return <EditorForm close={close} submitLabel={kind === 'editor' ? 'Thêm người chỉnh sửa' : 'Thêm thành viên'} onSave={async data => {
    if (kind === 'editor') return onEditor(String(data.get('email') || '').trim(), String(data.get('personId') || ''))
    return onGuest({ ...readFields(data, sectionFields.people.fields), id: newId(), values: readCustomValues(data, columns) })
  }}>
    <FieldGroup title="AI">
      {role === 'owner' && <div className="member-kind" role="group" aria-label="Loại thành viên">
        <button type="button" className={kind === 'guest' ? 'selected' : ''} aria-pressed={kind === 'guest'} onClick={() => setKind('guest')}><Icon name="people" />Khách</button>
        <button type="button" className={kind === 'editor' ? 'selected' : ''} aria-pressed={kind === 'editor'} onClick={() => setKind('editor')}><Icon name="edit" />Người chỉnh sửa</button>
      </div>}
      <p className="member-kind-description">{kind === 'editor' ? 'Có thể chỉnh sửa và bình chọn sau khi kích hoạt quyền truy cập.' : 'Tham gia chuyến đi, không có quyền chỉnh sửa.'}</p>
      {kind === 'editor' ? <><Field label="Email" required><input name="email" type="email" required placeholder="ten@example.com" /></Field><p className="field-help">Tên sẽ được lấy từ tài khoản TripPlan.</p>
        {!!people.length && <Field label="Liên kết thành viên hiện có" optional><select name="personId" defaultValue=""><option value="">Tạo thành viên mới</option>{people.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></Field>}
        {!!people.length && <p className="field-help">Nếu người này đã có trong danh sách, hãy chọn họ để tránh thêm trùng.</p>}
      </> : <>
        <TextField field={sectionFields.people.fields[0]} />
        <TextField field={contactField} />
        <CustomFields columns={columns} values={{}} />
      </>}
    </FieldGroup>
  </EditorForm>
}

function ParticipantPicker({ people, choice, currentIds }) {
  const [mode, setMode] = useState(choice?.mode || 'all')
  return <><Field label="Người tham gia"><select name="participantMode" value={mode} onChange={event => setMode(event.target.value)}><option value="all">Tất cả thành viên</option><option value="selected">Chọn thành viên</option></select></Field>
    {mode === 'selected' && <fieldset className="participant-choices"><legend>Chọn ít nhất một người</legend>{people.map(person => <label key={person.id}><input type="checkbox" name="participantIds" value={person.id} defaultChecked={choice?.participantIds?.includes(person.id) || false} /> {person.name}{currentIds.has(person.id) ? '' : ' (đã rời chuyến đi)'}</label>)}</fieldset>}</>
}

function readFields(data, fields) {
  const values = {}
  for (const { name, label, type, required } of fields) {
    const value = String(data.get(name) ?? '').trim()
    if (required && !value) throw new Error(`Nhập ${label.toLocaleLowerCase('vi-VN')}.`)
    if (type === 'number') {
      const amount = parseNumberInput(value)
      if (!Number.isSafeInteger(amount) || amount < 1) throw new Error('Nhập số tiền nguyên dương bằng VND.')
      values[name] = amount
    } else {
      values[name] = value
    }
  }
  return values
}

function selectedFiles(data, key) {
  return data.getAll(key).filter(file => typeof file !== 'string' && file.size > 0)
}

function Attachment({ image }) {
  return <SecureImage className="bill-image" src={image.url} alt={image.name || 'Ảnh đính kèm'} />
}

export function nextPhotoIndex(index, direction, count) {
  return Math.max(0, Math.min(count - 1, index + direction))
}

export function HotelPhotoViewer({ photos, initialIndex, hotelName, onDelete, busy }) {
  const [index, setIndex] = useState(initialIndex)
  const photo = photos[index]
  function move(direction) {
    setIndex(current => nextPhotoIndex(current, direction, photos.length))
  }
  return <div className="photo-viewer" tabIndex={0} aria-label={`Ảnh khách sạn ${hotelName}`} onKeyDown={event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      move(event.key === 'ArrowLeft' ? -1 : 1)
    }
  }}>
    <SecureImage className="bill-image photo-viewer-image" src={photo.url} alt={`${hotelName} · Ảnh ${index + 1}`} />
    {photos.length > 1 && <div className="photo-viewer-controls">
      <button type="button" className="button button-small" aria-label="Ảnh trước" disabled={index === 0} onClick={() => move(-1)}>‹</button>
      <span aria-live="polite">{index + 1} / {photos.length}</span>
      <button type="button" className="button button-small" aria-label="Ảnh tiếp theo" disabled={index === photos.length - 1} onClick={() => move(1)}>›</button>
    </div>}
    {onDelete && <div className="photo-viewer-actions"><button type="button" className="button photo-viewer-delete" disabled={busy} onClick={() => onDelete(photo)}><Icon name="delete" /> Xóa ảnh</button></div>}
  </div>
}

function AddAction({ label, onClick, busy }) {
  return <button type="button" className="button button-small button-primary" disabled={busy} onClick={onClick}><Icon name="add" />{label}</button>
}

function SectionHeading({ title, description, editable, busy, addLabel, onAdd, icon }) {
  return <div className="work-heading">
    <div><h2 className="work-title">{icon && <Icon name={icon} className="section-title-icon" />}{title}</h2><p className="work-subtitle">{description}</p></div>
    {editable && <div className="heading-actions sticky-add"><AddAction label={addLabel} onClick={onAdd} busy={busy} /></div>}
  </div>
}

function SectionRowActions({ name, editLabel, busy, onEdit, onRemove }) {
  return <>
    <div className="section-row-actions section-desktop-actions">
      <button className="button button-small" type="button" disabled={busy} aria-label={editLabel} onClick={onEdit}><Icon name="edit" /></button>
      <RemoveButton label={`Xóa ${name}`} disabled={busy} onClick={onRemove} />
    </div>
    <RowMoreMenu label={`Tùy chọn ${name}`}>
        <button className="button button-small" type="button" disabled={busy} onClick={onEdit}><Icon name="edit" />Sửa</button>
        <button className="button button-small" type="button" disabled={busy} onClick={onRemove}><Icon name="delete" />Xóa</button>
    </RowMoreMenu>
  </>
}

export const allMembersLabel = 'Tất cả thành viên'

export function expenseParticipantNames(trip, expenseId) {
  const current = trip.people || []
  const choice = trip.settlement?.expenses?.[expenseId]
  if (choice?.mode !== 'selected') return current.map(person => person.name)
  const people = new Map([...(trip.settlement?.people || []), ...current].map(person => [person.id, person.name]))
  return (choice.participantIds || []).map(id => people.get(id) || 'Không rõ thành viên')
}

export function expenseIncludesAllMembers(trip, expenseId) {
  const current = trip.people || []
  if (!current.length) return false
  const choice = trip.settlement?.expenses?.[expenseId]
  if (!choice || choice.mode !== 'selected') return true
  const ids = new Set(choice.participantIds || [])
  return current.length === ids.size && current.every(person => ids.has(person.id))
}

export function expenseParticipantDisplay(trip, expenseId) {
  if (expenseIncludesAllMembers(trip, expenseId)) return allMembersLabel
  const names = expenseParticipantNames(trip, expenseId)
  return names.length ? names.join(', ') : 'Chưa có thành viên'
}

function ParticipantSummary({ trip, expenseId }) {
  if (expenseIncludesAllMembers(trip, expenseId)) return <span>{allMembersLabel}</span>
  const names = expenseParticipantNames(trip, expenseId)
  if (!names.length) return <span>Chưa có thành viên</span>
  if (names.length <= 2) return <span>{names.join(', ')}</span>
  return <details className="expense-participants"><summary aria-label={`Xem người tham gia: ${names.slice(0, 2).join(', ')}`}><span>{names.slice(0, 2).join(', ')}</span><span className="participant-toggle"><Icon name="caretSquare" /></span></summary><span>{names.slice(2).join(', ')}</span></details>
}

export function TableSection({ trip, sectionId, editable, role, addEditor, busy, save, modal, importDraft, expenseView = 'expenses', setExpenseView, sectionTabs, searchQuery = '', onSearchQueryChange, searchId, showSettlement = false, onShowSettlement }) {
  const custom = trip.customSections?.find(section => section.id === sectionId)
  const definition = sectionFields[sectionId] ?? {
    title: custom?.name, description: 'Bảng tùy chỉnh để nhóm lưu những điều cần nhớ.',
    addLabel: 'Thêm dòng', editLabel: 'Sửa dòng', fields: [{ ...nameField, label: 'Mục' }],
  }
  const { title, description, addLabel, editLabel, fields } = definition
  const rows = custom ? custom.rows : (trip[sectionId] ?? [])
  const columns = trip.columns?.[sectionId] ?? []
  const expenses = sectionId === 'expenses'
  const mobileCards = ['people', 'expenses', 'transit', 'rentalVehicles'].includes(sectionId)
  const MobileDetails = expenses ? 'details' : 'div'
  const tableFields = sectionId === 'transit' ? fields.filter(field => !['date', 'arrivalDate'].includes(field.name)) : expenses ? fields.filter(field => field.name !== 'time') : fields
  const tableClass = { people: 'people-table', expenses: 'expense-table', transit: 'transit-table', rentalVehicles: 'rental-table' }[sectionId] ?? 'custom-table'
  const numbered = sectionId === 'people'
  const baseWidth = { people: 480, expenses: 1050, transit: 900, rentalVehicles: 950 }[sectionId] ?? 480
  const columnCount = tableFields.length + columns.length + 2 * Number(expenses) + Number(editable) + Number(numbered)
  const displayRows = expenses ? [...rows].sort((a, b) => {
    if (!a.date) return b.date ? 1 : 0
    if (!b.date) return -1
    return a.date.localeCompare(b.date)
  }) : rows
  const visibleRows = expenses ? filterByQuery(displayRows, searchQuery, expenseSearchTexts) : displayRows
  const expenseSuggestions = expenses ? suggestionValues(rows, expenseSearchTexts) : []
  const rowGroups = expenses ? visibleRows.reduce((groups, row) => {
    const date = row.date || ''
    if (!groups.length || groups[groups.length - 1].date !== date) groups.push({ date, rows: [] })
    groups[groups.length - 1].rows.push(row)
    return groups
  }, []) : [{ rows: visibleRows }]

  function persist(nextRows, nextColumns, message) {
    const sectionData = custom
      ? { customSections: trip.customSections.map(section => section.id === sectionId ? { ...section, rows: nextRows } : section) }
      : { [sectionId]: nextRows }
    let settlement = trip.settlement
    if (sectionId === 'people' && settlement) settlement = prepareSettlement({ ...trip, people: nextRows })
    if (expenses && settlement) {
      const ids = new Set(nextRows.map(item => item.id))
      settlement = { ...settlement, expenses: Object.fromEntries(Object.entries(settlement.expenses).filter(([id]) => ids.has(id))) }
    }
    return save({ ...trip, ...sectionData, ...(settlement ? { settlement } : {}), columns: { ...trip.columns, [sectionId]: nextColumns } }, message, settlement ? { strictRevision: true } : undefined)
  }

  function saveRow(row, candidate, message) {
    const nextRows = row ? rows.map(item => item.id === row.id ? candidate : item) : [...rows, candidate]
    const result = persist(nextRows, columns, message)
    if (!row) flashNewRow(candidate.id)
    return result
  }

  function updateColumns(nextColumns, transformRow) {
    return persist(rows.map(transformRow), nextColumns, 'Đã cập nhật cột.')
  }

  function openRow(row, draftName) {
    const heading = row ? editLabel : addLabel
    const now = new Date()
    const pad = number => String(number).padStart(2, '0')
    const expenseDefaults = expenses && !row ? { date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`, time: `${pad(now.getHours())}:${pad(now.getMinutes())}` } : {}
    if (sectionId === 'people' && !row) {
      modal.open(heading, <AddMemberForm role={role} people={rows} columns={columns} close={modal.close} onEditor={addEditor}
        onGuest={candidate => saveRow(null, candidate, 'Đã thêm thành viên.')} />)
      return
    }
    const oldChoice = trip.settlement?.expenses?.[row?.id]
    const currentIds = new Set((trip.people || []).map(person => person.id))
    const historical = (trip.settlement?.people || []).filter(person => !currentIds.has(person.id) && (oldChoice?.participantIds?.includes(person.id) || oldChoice?.payerId === person.id))
    const selectablePeople = [...(trip.people || []), ...historical]
    const payerMatches = selectablePeople.filter(person => person.name === row?.payer)
    const defaultPayer = oldChoice?.payerId || (payerMatches.length === 1 ? payerMatches[0].id : '')
    modal.open(heading, <EditorForm close={modal.close} submitLabel={row ? 'Lưu' : addLabel} onSave={async data => {
      const values = readFields(data, expenses ? fields.filter(field => field.name !== 'payer') : fields)
      const payerId = expenses ? String(data.get('payerId') || '') : ''
      const payer = expenses ? selectablePeople.find(person => person.id === payerId) : null
      if (expenses && !payer) throw new Error('Chọn người thanh toán trong danh sách thành viên.')
      if (expenses) values.payer = payer.name
      const candidate = { ...row, id: row?.id ?? newId(), ...values, values: readCustomValues(data, columns) }
      let settlement
      if (expenses) {
        const mode = String(data.get('participantMode') || 'all')
        const participantIds = mode === 'selected' ? data.getAll('participantIds').map(String) : []
        if ((mode === 'all' && !trip.people.length) || (mode === 'selected' && !participantIds.length)) throw new Error('Chọn ít nhất một người tham gia.')
        if (!['all', 'selected'].includes(mode) || participantIds.some(id => !selectablePeople.some(person => person.id === id))) throw new Error('Người tham gia không hợp lệ.')
        settlement = prepareSettlement(trip)
        settlement.expenses = { ...settlement.expenses, [candidate.id]: { mode, participantIds, payerId } }
      }
      const [bill] = selectedFiles(data, 'bill')
      if (expenses && bill) candidate.bill = await modal.upload(bill)
      if (expenses) {
        const nextRows = row ? rows.map(item => item.id === row.id ? candidate : item) : [...rows, candidate]
        await save({ ...trip, expenses: nextRows, settlement }, row ? 'Đã lưu thay đổi.' : 'Đã thêm thông tin.', { strictRevision: true })
        if (!row) flashNewRow(candidate.id)
      } else await saveRow(row, candidate, row ? 'Đã lưu thay đổi.' : 'Đã thêm thông tin.')
    }}>
      {(definition.groups || [{ names: fields.map(field => field.name) }]).map(group => {
        const items = group.names.map(name => {
          if (name === 'participants') return expenses ? <ParticipantPicker key="participants" people={selectablePeople} choice={oldChoice} currentIds={currentIds} /> : null
          if (name === 'bill') return expenses ? <Field key="bill" label={row?.bill ? 'Thay ảnh hóa đơn' : 'Ảnh'} optional>
            <FilePicker name="bill" accept={imageTypes} />
          </Field> : null
          const field = fields.find(item => item.name === name)
          if (!field) return null
          if (expenses && field.name === 'payer') return <PilotField key="payer" label="Người thanh toán" required><select name="payerId" required defaultValue={defaultPayer}>
            <option value="" disabled>Chọn thành viên</option>{selectablePeople.map(person => <option key={person.id} value={person.id}>{person.name}{currentIds.has(person.id) ? '' : ' (đã rời chuyến đi)'}</option>)}
          </select></PilotField>
          return <TextField key={field.name} field={field} pilot={expenses} value={row?.[field.name] ?? expenseDefaults[field.name] ?? (field.name === 'name' ? draftName : '')} />
        })
        return group.title ? <FieldGroup title={group.title} key={group.title}>{items}</FieldGroup> : items
      })}
      <CustomFields columns={columns} values={row?.values ?? {}} />
    </EditorForm>)
  }

  function inspectBill(row) {
    const title = row.bill ? 'Hóa đơn' : 'Thêm ảnh hóa đơn'
    modal.open(title, <>
      {row.bill && <Attachment image={row.bill} />}
      {editable && <EditorForm close={modal.close} submitLabel={row.bill ? 'Lưu ảnh thay thế' : 'Lưu hóa đơn'} onSave={async data => {
        const [file] = selectedFiles(data, 'bill')
        if (!file) throw new Error('Chọn ảnh hóa đơn.')
        const bill = await modal.upload(file)
        await saveRow(row, { ...row, bill }, row.bill ? 'Đã thay ảnh hóa đơn.' : 'Đã lưu hóa đơn.')
      }}>
        <Field label={row.bill ? 'Ảnh thay thế' : 'Ảnh hóa đơn'} required><FilePicker name="bill" accept={imageTypes} required /></Field>
      </EditorForm>}
    </>, row.name)
  }

  function removeRow(row) {
    const label = row.name || row.pickup
    modal.open('Xóa dòng?', <EditorForm close={modal.close} submitLabel="Xóa dòng" onSave={() =>
      persist(rows.filter(item => item.id !== row.id), columns, 'Đã xóa dòng.')
    } />, `Bạn có muốn xóa “${label}” khỏi mục này?`)
  }

  function renderBill(row) {
    return row.bill || editable
      ? <button type="button" className="button button-small expense-bill" disabled={busy} onClick={() => inspectBill(row)} aria-label={`${row.bill ? 'Xem hóa đơn' : 'Tải hóa đơn'} cho ${row.name}`}>
        {row.bill ? 'Xem hóa đơn' : 'Tải hóa đơn'}
      </button>
      : '—'
  }

  function renderValue(row, field) {
    const value = row[field.name]
    if (((sectionId === 'transit' && field.name === 'pickup') || (sectionId === 'rentalVehicles' && field.name === 'location')) && value) {
      return <><span className="table-location">{value}</span><a className="map-link" href={mapUrl(value)} target="_blank" rel="noopener noreferrer" aria-label={`Bản đồ: ${value}`}><Icon name="pin" /> Xem bản đồ</a></>
    }
    if (expenses && field.name === 'date') return <>{value ? formatDate(value) : '—'}{row.time && <span className="expense-time"> · {row.time}</span>}</>
    if (field.type === 'date') return value ? formatDate(value) : '—'
    if (field.name === 'start') return <><time className="transport-time">{value}</time>{row.date && <span className="activity-note transport-date">{formatDate(row.date)}</span>}</>
    if (field.name === 'arrival') return <><span className="transport-time">{value || '—'}</span>{row.arrivalDate && <span className="activity-note transport-date">{formatDate(row.arrivalDate)}</span>}</>
    if (field.name === 'mode') return <span className="transport-mode">{value === 'Car' && <Icon name="transit" />}<strong className="activity-name">{transitModes[value] || '—'}</strong></span>
    if (field.name === 'phone') return value ? <span className="table-phone"><Icon name="phone" />{value}</span> : '—'
    if (field.name === 'name') return <>{sectionId === 'people' && value && <span className="member-initial" aria-hidden="true">{Array.from(value)[0].toLocaleUpperCase()}</span>}<strong className="activity-name">{value || (sectionId === 'transit' ? 'Chưa đặt tên' : '')}</strong></>
    if (field.name === 'amount') return formatMoney(value)
    return value || '—'
  }

  return <>
    {editable && <ImportTrigger draft={importDraft} category={sectionId} onImport={name => openRow(null, name)} />}
    {expenses ? <WorkspaceHeading title={title} description={description} icon="expenses">
      {(editable || expenseView === 'settlement') && <WorkspaceActions>
        {editable && (expenseView === 'settlement'
          ? <WorkspaceAction icon="add" variant="default" disabled={busy || !trip.people.length}
              onClick={() => openContributionDialog({ trip, save, modal })}>Thêm đóng góp</WorkspaceAction>
          : <WorkspaceAction icon="add" variant="default" disabled={busy} onClick={() => openRow()}>{addLabel}</WorkspaceAction>)}
        {expenseView === 'settlement' && <WorkspaceAction disabled={busy} onClick={onShowSettlement}>Chia tiền cuối chuyến</WorkspaceAction>}
      </WorkspaceActions>}
    </WorkspaceHeading> : <SectionHeading title={title} description={description} editable={editable} busy={busy} addLabel={addLabel}
      onAdd={() => openRow()} icon={{ people: 'people', transit: 'transit', rentalVehicles: 'transit' }[sectionId]} />}
    {sectionTabs}
    {expenses && trip.fund && <Fund trip={trip} editable={editable && !trip.settlement} busy={busy} save={save} modal={modal} onCreateContribution={setExpenseView ? () => setExpenseView('settlement') : undefined} />}
    {expenses && setExpenseView && <div className="transit-subtabs design-tabs expense-tabs" role="group" aria-label="Thông tin chi phí">
      <Button variant="ghost" type="button" className={`button button-small${expenseView === 'expenses' ? ' button-primary' : ''}`} aria-pressed={expenseView === 'expenses'} onClick={() => setExpenseView('expenses')}><Icon name="expenses" /><span>Khoản chi</span></Button>
      <Button variant="ghost" type="button" className={`button button-small${expenseView === 'settlement' ? ' button-primary' : ''}`} aria-pressed={expenseView === 'settlement'} onClick={() => setExpenseView('settlement')}><Icon name="people" /><span>Đóng góp &amp; quyết toán</span></Button>
    </div>}
    <div key={expenses ? expenseView : sectionId} className="section-swap">
    {expenses && expenseView === 'settlement' ? <SettlementPanel trip={trip} editable={editable} busy={busy} save={save} modal={modal} showResult={showSettlement} /> : <>
    {expenses && onSearchQueryChange && <SectionSearch id={searchId} value={searchQuery} onChange={onSearchQueryChange} suggestions={expenseSuggestions} placeholder="Tìm khoản chi" />}
    {editable && <div className="column-toolbar">
      <ColumnControls columns={columns} rows={rows} editable={editable} busy={busy} modal={modal} menuLabel={expenses ? 'Tùy chọn bảng chi phí' : undefined}
        onChange={updateColumns} />
    </div>}
    {!mobileCards && <p className="mobile-table-cue">Vuốt ngang để xem thêm cột và thao tác ↔</p>}
    <div className={`table-scroll${mobileCards ? ' mobile-card-table' : ' mobile-scroll-table'}`} tabIndex={0} aria-label={`Bảng ${title}`}>
      <table className={tableClass} style={{ minWidth: baseWidth + columns.length * 160 }}>
        <thead><tr>
          {numbered && <th scope="col" className="row-number" aria-label="Thứ tự">#</th>}
          {tableFields.map(field => <Fragment key={field.name}><th scope="col"><ColumnLabel icon={fieldIcons[field.name] || 'custom'}>{field.label}</ColumnLabel></th>{expenses && field.name === 'payer' && <th scope="col"><ColumnLabel icon="people">Người tham gia</ColumnLabel></th>}</Fragment>)}
          {expenses && <th scope="col"><ColumnLabel icon="image">Hóa đơn</ColumnLabel></th>}
          <CustomHeaders columns={columns} editable={editable} busy={busy} modal={modal} onChange={updateColumns} />
          {editable && <th className="row-actions-heading" scope="col"><ColumnLabel icon="edit">Thao tác</ColumnLabel></th>}
        </tr></thead>
        {visibleRows.length ? rowGroups.map((group, index) => <tbody key={expenses ? group.date : index}>
          {expenses && <tr className="expense-date-heading"><th scope="rowgroup" colSpan={columnCount}>{group.date ? formatDate(group.date) : 'Chưa có ngày'}</th></tr>}
          {group.rows.map((row, rowIndex) => <tr key={row.id} data-flash-id={row.id} className={mobileCards ? 'mobile-card-row' : undefined}>
            {numbered && <td className="row-number">{rowIndex + 1}</td>}
            {tableFields.map((field, index) => <Fragment key={field.name}><td className={`${index === 0 && mobileCards ? 'mobile-card-main ' : ''}field-${field.name}`}>{renderValue(row, field)}
              {index === 0 && expenses && <div className="mobile-card-preview">{renderValue(row, tableFields[1])}</div>}
              {index === 0 && expenses && <div className="mobile-expense-payer">Thanh toán: {row.payer || '—'}</div>}
              {index === 0 && expenses && (row.bill || editable) && <div className="mobile-card-receipt">{renderBill(row)}</div>}
              {index === 0 && mobileCards && <MobileDetails className="mobile-card-details">{expenses && <summary>Xem chi tiết</summary>}<dl>
                {sectionId === 'transit' ? <>
                  {tableFields.slice(1).filter(item => item.name === 'mode').map(item => <div className="mobile-detail transit-mode-detail" key={item.name}><dt>{item.label}</dt><dd>{renderValue(row, item)}</dd></div>)}
                  {tableFields.filter(item => ['start', 'arrival'].includes(item.name)).map(item => <div className="mobile-detail transit-journey-detail" key={item.name}><dt>{item.label}</dt><dd>{renderValue(row, item)}</dd></div>)}
                  {tableFields.slice(1).filter(item => !['mode', 'start', 'arrival'].includes(item.name)).map(item => <div className={`mobile-detail transit-${item.name}-detail`} key={item.name}><dt>{item.label}</dt><dd>{renderValue(row, item)}</dd></div>)}
                </> : sectionId === 'rentalVehicles' ? <>
                  {tableFields.filter(item => ['pickupDate', 'returnDate'].includes(item.name)).map(item => <div className="mobile-detail rental-date-detail" key={item.name}><dt>{item.label}</dt><dd>{renderValue(row, item)}</dd></div>)}
                  {['location', 'phone'].map(name => tableFields.find(item => item.name === name)).filter(Boolean).map(item => <div className="mobile-detail rental-info-detail" key={item.name}><dt>{item.label}</dt><dd>{renderValue(row, item)}</dd></div>)}
                </> : tableFields.slice(1).filter(item => !expenses || !['date', 'amount'].includes(item.name)).map(item => <div className="mobile-detail" key={item.name}><dt>{item.label}</dt><dd>{renderValue(row, item)}</dd></div>)}
                {expenses && row.time && <div className="mobile-detail"><dt>Giờ</dt><dd>{row.time}</dd></div>}
                {expenses && <div className="mobile-detail"><dt>Người tham gia</dt><dd>{expenseParticipantDisplay(trip, row.id)}</dd></div>}
                <MobileCustomDetails columns={columns} row={row} />
              </dl></MobileDetails>}
            </td>{expenses && field.name === 'payer' && <td><ParticipantSummary trip={trip} expenseId={row.id} /></td>}</Fragment>)}
            {expenses && <td>{renderBill(row)}</td>}
            <CustomCells columns={columns} row={row} editable={editable} onEdit={() => openRow(row)} />
            {editable && <td className="row-action-cell"><SectionRowActions name={row.name || row.pickup || 'mục này'} editLabel={`Sửa ${row.name || row.pickup}`} busy={busy} onEdit={() => openRow(row)} onRemove={() => removeRow(row)} /></td>}
          </tr>)}
        </tbody>) : <tbody><tr><td colSpan={columnCount} className="empty-table-message">{!rows.length ? (editable ? 'Chưa có dữ liệu. Hãy thêm một dòng.' : 'Chưa có dữ liệu.') : 'Không tìm thấy khoản chi.'}</td></tr></tbody>}
      </table>
    </div>
    {expenses && <div className="expense-total" aria-live="polite">Tổng cộng <strong>{formatMoney(rows.reduce((sum, row) => sum + BigInt(row.amount), 0n))}</strong></div>}
    {sectionId === 'people' && <div className="work-footer"><span>Danh sách liên hệ của chuyến đi</span><span>{rows.length} thành viên</span></div>}
    </>}
    </div>
  </>
}

function HotelSection({ trip, editable, busy, save, modal, importDraft }) {
  const hotels = trip.hotels ?? []
  const columns = trip.columns?.hotel ?? []

  function updateColumns(nextColumns, transformRow) {
    return save({ ...trip, hotels: hotels.map(transformRow), columns: { ...trip.columns, hotel: nextColumns } }, 'Đã cập nhật cột.')
  }

  function editHotel(hotel, draftName) {
    const editing = Boolean(hotel)
    modal.open(editing ? 'Sửa khách sạn' : 'Thêm khách sạn', <EditorForm close={modal.close} submitLabel={editing ? 'Lưu khách sạn' : 'Thêm khách sạn'} onSave={async data => {
      const { name, location, phone } = readFields(data, [nameField, { name: 'location', label: 'Địa điểm', required: true }, contactField])
      const photos = await Promise.all(selectedFiles(data, 'images').map(file => modal.upload(file)))
      const candidate = { ...hotel, id: hotel?.id ?? newId(), name, location, phone, photos: [...(hotel?.photos ?? []), ...photos], values: readCustomValues(data, columns) }
      const nextHotels = editing ? hotels.map(item => item.id === hotel.id ? candidate : item) : [...hotels, candidate]
      await save({ ...trip, hotels: nextHotels }, editing ? 'Đã lưu khách sạn.' : 'Đã thêm khách sạn.')
      if (!editing) flashNewRow(candidate.id)
    }}>
      <FieldGroup title="Ở ĐÂU">
        <Field label="Tên khách sạn" required><input name="name" defaultValue={hotel?.name || draftName || ''} required maxLength={120} /></Field>
        <Field label="Địa điểm" required><input name="location" defaultValue={hotel?.location} required maxLength={160} /></Field>
      </FieldGroup>
      <FieldGroup title="LIÊN HỆ">
        <Field label="Số điện thoại" optional><input name="phone" type="tel" defaultValue={hotel?.phone} maxLength={40} /></Field>
      </FieldGroup>
      <FieldGroup title="ẢNH">
        <Field label="Ảnh khách sạn" optional><FilePicker name="images" accept={imageTypes} multiple /></Field>
      </FieldGroup>
      <CustomFields columns={columns} values={hotel?.values ?? {}} />
    </EditorForm>)
  }

  function addPhotos(hotel) {
    modal.open('Thêm ảnh', <EditorForm close={modal.close} submitLabel="Thêm ảnh" onSave={async data => {
      const files = selectedFiles(data, 'images')
      if (!files.length) throw new Error('Chọn ít nhất một ảnh.')
      const photos = await Promise.all(files.map(file => modal.upload(file)))
      const nextHotels = hotels.map(item => item.id === hotel.id ? { ...item, photos: [...item.photos, ...photos] } : item)
      await save({ ...trip, hotels: nextHotels }, 'Đã thêm ảnh khách sạn.')
    }}>
      <Field label="Ảnh khách sạn" required><FilePicker name="images" accept={imageTypes} multiple required /></Field>
    </EditorForm>, hotel.name)
  }

  function removeHotel(hotel) {
    modal.open('Xóa lựa chọn khách sạn?', <EditorForm close={modal.close} submitLabel="Xóa khách sạn" onSave={() => {
      return save({ ...trip, hotels: hotels.filter(item => item.id !== hotel.id) }, 'Đã xóa khách sạn.')
    }} />, `“${hotel.name}” sẽ bị xóa cùng ảnh.`)
  }

  function removePhoto(hotel, photo) {
    modal.open('Xóa ảnh khách sạn?', <EditorForm close={modal.close} submitLabel="Xóa ảnh" onSave={() => {
      const nextHotels = hotels.map(item => item.id === hotel.id ? { ...item, photos: (item.photos || []).filter(image => image.id !== photo.id) } : item)
      return save({ ...trip, hotels: nextHotels }, 'Đã xóa ảnh khách sạn.', { strictRevision: true, conflictMessage: 'Chuyến đi đã thay đổi. Đóng hộp thoại và kiểm tra lại ảnh trước khi lưu.' })
    }} />, `Bạn có muốn xóa ảnh của “${hotel.name}”?`)
  }

  return <>
    {editable && <ImportTrigger draft={importDraft} category="hotel" onImport={name => editHotel(null, name)} />}
    <SectionHeading title="Lựa chọn khách sạn" icon="hotel" description="Lưu và so sánh những lựa chọn chỗ ở của nhóm."
      editable={editable} busy={busy} addLabel="Thêm khách sạn" onAdd={() => editHotel()} />
    {editable && <div className="column-toolbar">
      <ColumnControls columns={columns} editable={editable} busy={busy} modal={modal} onChange={updateColumns} />
    </div>}
    {hotels.length ? <div className="table-scroll mobile-card-table" tabIndex={0} aria-label="Bảng lựa chọn khách sạn">
      <table className="hotel-table" style={{ minWidth: 1000 + columns.length * 160 }}>
        <thead><tr><th scope="col" className="row-number" aria-label="Thứ tự">#</th><th scope="col"><ColumnLabel icon="hotel">Khách sạn</ColumnLabel></th><th scope="col"><ColumnLabel icon="pin">Địa điểm</ColumnLabel></th><th scope="col"><ColumnLabel icon="phone">Số điện thoại</ColumnLabel></th><th scope="col"><ColumnLabel icon="image">Ảnh</ColumnLabel></th><CustomHeaders columns={columns} editable={editable} busy={busy} modal={modal} onChange={updateColumns} />{editable && <th scope="col" className="row-actions-heading"><ColumnLabel icon="edit">Thao tác</ColumnLabel></th>}</tr></thead>
        <tbody>{hotels.map((hotel, index) => {
          return <tr key={hotel.id} data-flash-id={hotel.id} className="mobile-card-row">
            <td className="row-number">{index + 1}</td>
            <td className="mobile-card-main"><div className="hotel-name-title">{hotel.photos?.length > 0 && <button type="button" className="hotel-name-preview" aria-label={`Xem ảnh của ${hotel.name}`} onClick={() => modal.open(`Ảnh khách sạn ${hotel.name}`, <HotelPhotoViewer photos={hotel.photos} initialIndex={0} hotelName={hotel.name} onDelete={editable ? selected => removePhoto(hotel, selected) : undefined} busy={busy} />)}><SecureImage src={hotel.photos[0].url} alt="" loading="lazy" /></button>}<strong className="activity-name">{hotel.name}</strong></div>
              <div className="mobile-card-details"><dl>
                <div className="mobile-detail hotel-location-detail"><dt>Địa điểm</dt><dd><span>{hotel.location || '—'}</span>{hotel.location && <a className="map-link" href={mapUrl(hotel.location)} target="_blank" rel="noopener noreferrer" aria-label={`Bản đồ: ${hotel.name}`}><Icon name="pin" /> Xem bản đồ</a>}</dd></div>
                <div className="mobile-detail hotel-phone-detail"><dt>Số điện thoại</dt><dd>{hotel.phone || '—'}</dd></div>
                <MobileCustomDetails columns={columns} row={hotel} />
              </dl></div>
            </td>
            <td><span className="table-location">{hotel.location || '—'}</span>{hotel.location && <a className="map-link" href={mapUrl(hotel.location)} target="_blank" rel="noopener noreferrer" aria-label={`Bản đồ: ${hotel.name}`}><Icon name="pin" /> Xem bản đồ</a>}</td>
            <td>{hotel.phone || '—'}</td>
            <td className="hotel-photo-cell">
              <span className="mobile-photo-label">Ảnh</span>
              {hotel.photos?.length ? <div className="hotel-gallery">
                {hotel.photos.map((photo, index) => <div key={photo.id} className="hotel-photo-item"><button type="button" className="hotel-photo"
                  onClick={() => modal.open(`Ảnh khách sạn ${hotel.name}`, <HotelPhotoViewer photos={hotel.photos} initialIndex={index} hotelName={hotel.name} onDelete={editable ? selected => removePhoto(hotel, selected) : undefined} busy={busy} />)}>
                  <SecureImage src={photo.url} alt={`${hotel.name} · Ảnh ${index + 1}`} loading="lazy" />
                </button></div>)}
              </div> : <span className="hotel-photos-empty">Chưa có ảnh</span>}
              {editable && <button className="button button-small add-hotel-photos" type="button" disabled={busy}
                aria-label={`Thêm ảnh cho ${hotel.name}`} onClick={() => addPhotos(hotel)}><Icon name="add" />Thêm ảnh</button>}
            </td>
            <CustomCells columns={columns} row={hotel} editable={editable && !busy} onEdit={() => editHotel(hotel)} />
            {editable && <td className="row-action-cell"><SectionRowActions name={hotel.name} editLabel={`Sửa khách sạn ${hotel.name}`} busy={busy} onEdit={() => editHotel(hotel)} onRemove={() => removeHotel(hotel)} /></td>}
          </tr>
        })}</tbody>
      </table>
    </div> : <div className="blank-section hotel-empty"><h3>Chưa có lựa chọn khách sạn</h3></div>}
  </>
}

function TransitSection(props) {
  const [view, setView] = useState(() => props.importDraft?.category === 'rentalVehicles' ? 'rentalVehicles' : 'transit')
  const tabs = <div className="transit-subtabs design-tabs transport-tabs" aria-label="Loại thông tin di chuyển">
      <button type="button" className={`button button-small${view === 'transit' ? ' button-primary' : ''}`} aria-pressed={view === 'transit'} onClick={() => setView('transit')}><Icon name="transit" />Phương tiện</button>
      <button type="button" className={`button button-small${view === 'rentalVehicles' ? ' button-primary' : ''}`} aria-pressed={view === 'rentalVehicles'} onClick={() => setView('rentalVehicles')}><Icon name="car" />Xe thuê</button>
    </div>
  return <TableSection {...props} sectionId={view} sectionTabs={tabs} />
}

function ExpenseSection(props) {
  const [view, setView] = useState('expenses')
  const [query, setQuery] = useState(props.initialSearch ?? '')
  const [showSettlement, setShowSettlement] = useState(false)
  const searchId = useId()
  function changeView(next) {
    if (next === view) return
    setQuery('')
    setView(next)
  }
  return <TableSection {...props} expenseView={view} setExpenseView={changeView} searchQuery={query} onSearchQueryChange={setQuery} searchId={searchId} showSettlement={showSettlement} onShowSettlement={() => setShowSettlement(true)} />
}

export default function Sections(props) {
  if (props.sectionId === 'expenses') return <ExpenseSection {...props} />
  if (props.sectionId === 'hotel') return <HotelSection {...props} />
  if (props.sectionId === 'transit') return <TransitSection {...props} />
  if (props.sectionId === 'favourite') return <Favourite {...props} />
  return <TableSection {...props} />
}
