import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { mapUrl, newId } from './model.js'
import Icon from './Icons.jsx'
import { dismissOnFocusExit, dismissOnOutsidePointer } from './more-menu.js'
import { rowMenuPosition } from './row-menu-position.js'

const DialogBusy = createContext(() => {})
const columnTypes = { text: 'Văn bản', time: 'Thời gian', selection: 'Lựa chọn', location: 'Địa điểm' }

export function MoreMenu({ className, children }) {
  const ref = useRef(null)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const onPointerDown = event => {
      if (ref.current) dismissOnOutsidePointer(ref.current, event.target)
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    return () => document.removeEventListener('pointerdown', onPointerDown, true)
  }, [open])
  return <details ref={ref} className={className} onToggle={event => setOpen(event.currentTarget.open)}
    onBlur={event => dismissOnFocusExit(event.currentTarget, event.relatedTarget)}
    onKeyDown={event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.currentTarget.open = false
        event.currentTarget.querySelector('summary')?.focus()
      }
    }}>{children}</details>
}

// Table-cell overflow can paint outside the cell while not receiving touch events on iOS.
export function RowMoreMenu({ label, title, children }) {
  const details = useRef(null)
  const overlay = useRef(null)
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState(null)
  const close = () => { if (details.current) details.current.open = false; setOpen(false) }
  const contains = target => Boolean(target && (details.current?.contains(target) || overlay.current?.contains(target)))

  useLayoutEffect(() => {
    if (!open) { setPosition(null); return }
    const place = () => {
      const trigger = details.current?.querySelector('summary')
      if (!trigger || !overlay.current) return
      setPosition(rowMenuPosition(trigger.getBoundingClientRect(), overlay.current.getBoundingClientRect(), { width: window.innerWidth, height: window.innerHeight }))
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true) }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onPointerDown = event => { if (!contains(event.target)) close() }
    const onKeyDown = event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        close()
        details.current?.querySelector('summary')?.focus()
      } else if (event.key === 'Tab') {
        const trigger = details.current?.querySelector('summary')
        const actions = [...(overlay.current?.querySelectorAll('button:not(:disabled)') || [])]
        if (!event.shiftKey && document.activeElement === trigger && actions.length) {
          event.preventDefault()
          actions[0].focus()
        } else if (event.shiftKey && document.activeElement === actions[0]) {
          event.preventDefault()
          trigger?.focus()
        } else if (!event.shiftKey && document.activeElement === actions.at(-1)) {
          const controls = [...document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]')]
            .filter(item => !overlay.current?.contains(item) && !item.matches(':disabled, [tabindex="-1"]') && item.getClientRects().length)
          const next = controls[controls.indexOf(trigger) + 1]
          if (next) { event.preventDefault(); close(); next.focus() }
        }
      }
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown)
    return () => { document.removeEventListener('pointerdown', onPointerDown, true); document.removeEventListener('keydown', onKeyDown) }
  }, [open])

  const menu = <div ref={overlay} className={`activity-actions-menu section-more-menu${open ? ' row-menu-overlay' : ''}`}
    style={open ? { left: position?.left ?? 0, top: position?.top ?? 0, visibility: position ? 'visible' : 'hidden' } : undefined}
    onClick={event => { if (event.target.closest('button')) close() }}>{children}</div>

  return <details ref={details} className="activity-actions-more" onToggle={event => setOpen(event.currentTarget.open)}
    onBlur={event => { if (event.relatedTarget && !contains(event.relatedTarget)) close() }}>
    <summary className="button more-button" aria-label={label} title={title || label}><Icon name="caretSquare" /></summary>
    {open ? createPortal(menu, document.body) : menu}
  </details>
}

export function ImportTrigger({ draft, category, onImport }) {
  useEffect(() => { if (draft?.category === category) onImport(draft.name) }, [draft?.id, category])
  return null
}

export function Field({ label, required, optional, children }) {
  return <label className="field"><span>{label}{required ? <span className="field-required"> *</span> : optional ? <span className="field-optional"> · tuỳ chọn</span> : null}</span>{children}</label>
}

export function FieldGroup({ children }) {
  return <fieldset className="field-group">{children}</fieldset>
}

export function FilePicker({ name, accept, multiple, required, buttonLabel = 'Chọn ảnh' }) {
  const [names, setNames] = useState('')
  return <span className="file-picker">
    <input className="visually-hidden" type="file" name={name} accept={accept} multiple={multiple} required={required}
      onChange={event => setNames([...event.target.files].map(file => file.name).join(', '))} />
    <span className="file-picker-button">{buttonLabel}</span>
    {names ? <span className="file-picker-name">{names}</span> : null}
  </span>
}

export function flashNewRow(id, duration = 800) {
  if (!id || typeof document === 'undefined') return
  window.setTimeout(() => {
    const el = document.querySelector(`[data-flash-id="${CSS.escape(String(id))}"]`)
    if (!el) return
    el.classList.add('motion-new-row')
    window.setTimeout(() => el.classList.remove('motion-new-row'), duration)
  }, 0)
}

export function useFlashRow(duration = 800) {
  const [id, setId] = useState(null)
  useEffect(() => {
    if (!id) return undefined
    const timer = window.setTimeout(() => setId(null), duration)
    return () => window.clearTimeout(timer)
  }, [id, duration])
  return [id, setId]
}

export function EditorForm({ onSave, children, submitLabel = 'Lưu', close, onCancel, className, submitIcon, cancelIcon }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const setDialogBusy = useContext(DialogBusy)
  const destructive = /^(Xóa|Xác nhận xóa)\b/u.test(submitLabel)
  const actionIcon = submitIcon || (/^(Thêm|Tạo)\b/u.test(submitLabel) ? 'add' : destructive ? 'delete' : undefined)
  async function submit(event) {
    event.preventDefault()
    if (saving) return
    const data = new FormData(event.currentTarget)
    setError('')
    setSaving(true)
    setDialogBusy(true)
    try {
      await onSave(data)
      close?.()
    } catch (failure) {
      setError(failure.message || 'Không thể lưu. Vui lòng thử lại.')
    } finally {
      setSaving(false)
      setDialogBusy(false)
    }
  }
  return <form onSubmit={submit} className={className}>
    <fieldset disabled={saving} className="form-fields">{children}</fieldset>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="modal-actions">
      {(close || onCancel) && <button type="button" className="button" onClick={onCancel || close} disabled={saving}>{cancelIcon && <Icon name={cancelIcon} />}Hủy</button>}
      <button type="submit" className={`button ${destructive ? 'button-danger' : 'button-primary'}`} disabled={saving}>{actionIcon && <Icon name={actionIcon} />}{saving ? 'Đang xử lý…' : submitLabel}</button>
    </div>
  </form>
}

export function Dialog({ title, description, children, onClose }) {
  const element = useRef(null)
  const titleId = useId()
  const descId = useId()
  const [busy, setBusy] = useState(false)
  function keepFocusInside(event) {
    if (event.key !== 'Tab') return
    const controls = [...event.currentTarget.querySelectorAll('button, input, select, textarea, a[href]')]
      .filter(control => !control.matches(':disabled, [tabindex="-1"]') && control.getClientRects().length)
    const first = controls[0]
    const last = controls.at(-1)
    if (!first) {
      event.preventDefault()
    } else if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }
  useLayoutEffect(() => {
    const dialog = element.current
    dialog.showModal()
    dialog.querySelector('.icon-close')?.focus({ preventScroll: true })
    return () => { if (dialog.open) dialog.close() }
  }, [])
  return <dialog ref={element} className="app-dialog" aria-labelledby={titleId}
    aria-describedby={description ? descId : undefined}
    onKeyDown={keepFocusInside}
    onCancel={event => { event.preventDefault(); if (!busy) onClose() }}
    onClick={event => { if (event.target === event.currentTarget && !busy) onClose() }}>
    <div className="modal">
      <div className="modal-top">
        <h2 id={titleId}>{title}</h2>
        <button type="button" className="icon-close" aria-label="Đóng" onClick={onClose} disabled={busy}>×</button>
      </div>
      {description && <p className="modal-copy" id={descId}>{description}</p>}
      <DialogBusy.Provider value={setBusy}>{children}</DialogBusy.Provider>
    </div>
  </dialog>
}

export function RemoveButton({ label, onClick, disabled }) {
  return <button type="button" className="remove-row" aria-label={label} title={label} onClick={onClick} disabled={disabled}><Icon name="delete" /></button>
}

function ColumnForm({ columns, initialId, onChange, close }) {
  const [selectedId, setSelectedId] = useState(initialId || '')
  const column = columns.find(item => item.id === selectedId)
  const [newType, setNewType] = useState('text')
  const type = column?.type || newType
  function process(data) {
    const name = String(data.get('name')).trim()
    if (!name) throw new Error('Nhập tên cột.')
    const choices = type === 'selection'
      ? [...new Set(String(data.get('choices')).split('\n').map(choice => choice.trim()).filter(Boolean))]
      : []
    if (type === 'selection' && !choices.length) throw new Error('Nhập ít nhất một lựa chọn.')
    const next = { id: column?.id || newId(), type, name, choices }
    const remaining = columns.filter(item => item.id !== next.id)
    remaining.splice(column ? Number(data.get('position')) - 1 : columns.length, 0, next)
    return onChange(remaining, row => {
      if (type !== 'selection' || !row.values?.[next.id] || choices.includes(row.values[next.id])) return row
      const { [next.id]: removed, ...values } = row.values
      return { ...row, values }
    })
  }
  return <EditorForm onSave={process} submitLabel={column ? 'Lưu cột' : 'Thêm cột'} close={close}>
    {initialId && <Field label="Cột cần chỉnh sửa"><select value={selectedId} onChange={event => setSelectedId(event.target.value)}>
      {columns.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select></Field>}
    <div key={selectedId}>
      <Field label="Tên cột"><input name="name" required maxLength="40" defaultValue={column?.name} /></Field>
      {column
        ? <Field label="Vị trí"><select name="position" defaultValue={columns.indexOf(column) + 1}>{columns.map((item, index) =>
          <option key={item.id} value={index + 1}>{index + 1}</option>)}</select></Field>
        : <Field label="Kiểu dữ liệu"><select value={newType} onChange={event => setNewType(event.target.value)}>
          {Object.entries(columnTypes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></Field>}
      {type === 'selection' && <Field label="Lựa chọn (mỗi dòng một mục)"><textarea name="choices" required defaultValue={column?.choices?.join('\n')} /></Field>}
    </div>
  </EditorForm>
}

function removeColumnDialog({ columns, modal, onChange, initialId }) {
  modal.open('Xóa cột', <EditorForm close={modal.close} submitLabel="Xóa cột" onSave={data => {
    const id = data.get('column')
    return onChange(columns.filter(column => column.id !== id), row => {
      const { [id]: removed, ...values } = row.values || {}
      return { ...row, values }
    })
  }}>
    <Field label="Cột tùy chỉnh"><select name="column" defaultValue={initialId || ''} required>
      <option value="" disabled>Chọn cột</option>
      {columns.map(column => <option value={column.id} key={column.id}>{column.name}</option>)}
    </select></Field>
  </EditorForm>, 'Mọi giá trị trong cột đã chọn cũng sẽ bị xóa.')
}

export function ColumnControls({ columns, editable, busy, modal, onChange, mobileExtra, menuOnly = false, menuLabel = 'Tùy chọn khác' }) {
  if (!editable) return null
  const edit = initialId => modal.open(initialId ? 'Chỉnh sửa cột' : 'Thêm cột',
    <ColumnForm columns={columns} initialId={initialId} onChange={onChange} close={modal.close} />)
  const buttons = <>
    <button className="button button-small" type="button" disabled={busy} onClick={() => edit()}><Icon name="add" /> Thêm cột</button>
    {columns.length > 0 && <button className="button button-small column-icon-action" type="button" disabled={busy} aria-label="Sửa cột" title="Sửa cột" onClick={() => edit(columns[0].id)}><Icon name="edit" /><span>Sửa cột</span></button>}
    <button className="button button-small column-icon-action column-delete-action" type="button" disabled={busy} aria-label="Xóa cột" title="Xóa cột" onClick={() => {
      if (columns.length) removeColumnDialog({ columns, modal, onChange })
      else modal.open('Xóa cột', null, 'Mục này chưa có cột tùy chỉnh.')
    }}><Icon name="delete" /><span>Xóa cột</span></button>
  </>
  return <div className={`column-actions-wrap${menuOnly ? ' menu-only' : ''}`}>
    <div className="column-actions-desktop">{buttons}</div>
    <MoreMenu className="column-actions">
      <summary className="button button-small more-button" aria-label={menuLabel} title={menuLabel}><Icon name="caretSquare" /></summary>
      <div className="column-actions-menu" onClick={event => {
        if (event.target.closest('button')) event.currentTarget.parentElement.open = false
      }}>
        {mobileExtra && <button className="button button-small" type="button" disabled={mobileExtra.disabled} onClick={mobileExtra.onClick}>{mobileExtra.label}</button>}
        {buttons}
      </div>
    </MoreMenu>
  </div>
}

export function CustomHeaders({ columns, editable, busy, modal, onChange }) {
  return columns.map(column => <th scope="col" className="user-column" key={column.id}>
    <div className="column-head">
      <span title={column.name}>{column.name}</span>
      {editable && <RemoveButton label={`Xóa cột ${column.name}`} disabled={busy}
        onClick={() => removeColumnDialog({ columns, modal, onChange, initialId: column.id })} />}
    </div>
  </th>)
}

export function CustomCells({ columns, row, editable, onEdit }) {
  return columns.map(column => {
    const value = row.values?.[column.id]
    return <td className="custom-cell" key={column.id}>
      {editable && onEdit
        ? <button type="button" className="cell-edit" aria-label={`Sửa ${column.name}`} onClick={() => onEdit(column)}>{value || 'Thêm giá trị'}</button>
        : value || '—'}
      {column.type === 'location' && value && <a className="map-link" href={mapUrl(value)} target="_blank" rel="noopener noreferrer"><Icon name="pin" /> Bản đồ</a>}
    </td>
  })
}

export function MobileCustomDetails({ columns, row }) {
  return columns.map(column => {
    const value = row.values?.[column.id]
    return <div className="mobile-detail" key={column.id}><dt>{column.name}</dt><dd>{value || '—'}
      {column.type === 'location' && value && <a className="map-link" href={mapUrl(value)} target="_blank" rel="noopener noreferrer"><Icon name="pin" /> Bản đồ</a>}
    </dd></div>
  })
}

export function CustomFields({ columns, values = {} }) {
  return columns.map(column => <Field label={column.name} key={column.id}>
    {column.type === 'selection'
      ? <select name={`column-${column.id}`} defaultValue={values[column.id] || ''}>
        <option value="">—</option>
        {column.choices?.map(choice => <option key={choice} value={choice}>{choice}</option>)}
      </select>
      : <input name={`column-${column.id}`} type={column.type === 'time' ? 'time' : 'text'} maxLength="160" defaultValue={values[column.id] || ''} />}
  </Field>)
}

export function readCustomValues(data, columns) {
  return Object.fromEntries(columns.map(({ id }) => [id, String(data.get(`column-${id}`) || '').trim()]))
}
