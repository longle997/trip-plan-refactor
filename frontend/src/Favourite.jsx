import { useId, useState } from 'react'
import Icon from './Icons.jsx'
import SecureImage from './SecureImage.jsx'
import { EditorForm, Field, FilePicker, RowMoreMenu, useFlashRow } from './ui.jsx'
import { formatMoney, mapUrl, newId } from './model.js'
import { favouriteSearchTexts, filterByQuery, SectionSearch, suggestionValues } from './search.js'
import NumberInput, { parseNumberInput } from './NumberInput.jsx'

const imageTypes = 'image/jpeg,image/png,image/webp,image/gif'

export function fieldText(value, label, maximum, required = false) {
  const text = String(value ?? '').trim()
  if (required && !text) throw new Error(`Nhập ${label.toLocaleLowerCase('vi')}.`)
  if (text.length > maximum) throw new Error(`${label} tối đa ${maximum} ký tự.`)
  return text
}

export function checkInMapQuery(place) {
  return String(place ?? '').trim()
}

export function foodMapQuery(row) {
  const location = String(row?.location ?? '').trim()
  return location || String(row?.name ?? '').trim()
}

export function withFoodPrice(row, change = {}) {
  const current = row.photos || []
  const kept = change.removePhotoId ? current.filter(photo => photo.id !== change.removePhotoId) : current
  return {
    ...row,
    priceText: change.priceText === undefined ? row.priceText : change.priceText,
    photos: change.addPhotos ? [...kept, ...change.addPhotos] : kept,
  }
}

function selectedFiles(data, key) {
  return [...data.getAll(key)].filter(file => typeof file !== 'string' && file.size > 0)
}

function MapLink({ source, label }) {
  const query = String(source ?? '').trim()
  if (!query) return null
  return <a className="map-link" href={mapUrl(query)} target="_blank" rel="noopener noreferrer" aria-label={`Bản đồ: ${label || query}`}><Icon name="pin" /> Xem bản đồ</a>
}

export function splitHours(value) {
  const match = String(value || '').match(/^\s*([01]\d|2[0-3]):([0-5]\d)\s*[-–]\s*([01]\d|2[0-3]):([0-5]\d)\s*$/)
  return match ? [`${match[1]}:${match[2]}`, `${match[3]}:${match[4]}`] : ['', '']
}

export function displayPrice(value) {
  const text = String(value ?? '').trim()
  if (!text) return ''
  const number = parseNumberInput(text)
  return Number.isSafeInteger(number) && number >= 0 ? formatMoney(number) : text
}

export function displayHours(value) {
  const [start, end] = splitHours(value)
  return start ? `${start} – ${end}` : String(value || '')
}

function MenuViewer({ photos, initialIndex = 0, onDelete, name, busy, photoLabel = 'Ảnh thực đơn' }) {
  const [index, setIndex] = useState(initialIndex)
  const photo = photos[index]
  if (!photo) return null
  return <div className="photo-viewer" tabIndex={0} aria-label={`${photoLabel} ${name}`} onKeyDown={event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      setIndex(current => Math.max(0, Math.min(photos.length - 1, current + (event.key === 'ArrowLeft' ? -1 : 1))))
    }
  }}>
    <SecureImage className="bill-image photo-viewer-image" src={photo.url} alt={photo.name || photoLabel} />
    {photos.length > 1 && <div className="photo-viewer-controls">
      <button type="button" className="button button-small" aria-label="Ảnh trước" disabled={index === 0} onClick={() => setIndex(current => current - 1)}>‹</button>
      <span aria-live="polite">{index + 1} / {photos.length}</span>
      <button type="button" className="button button-small" aria-label="Ảnh tiếp theo" disabled={index === photos.length - 1} onClick={() => setIndex(current => current + 1)}>›</button>
    </div>}
    {onDelete && <div className="photo-viewer-actions"><button type="button" className="button photo-viewer-delete" disabled={busy} onClick={() => onDelete(photo)}><Icon name="delete" /> Xóa ảnh</button></div>}
  </div>
}

function MenuImages({ photos, onOpen, photoLabel = 'ảnh thực đơn' }) {
  if (!photos?.length) return <span className="hotel-photos-empty">Chưa có ảnh</span>
  return <div className="hotel-gallery">
    {photos.map((photo, index) => <div key={photo.id} className="hotel-photo-item">
      <button type="button" className="hotel-photo" onClick={() => onOpen(index)} aria-label={`Xem ${photoLabel} ${index + 1}`}>
        <SecureImage src={photo.url} alt="" />
      </button>
    </div>)}
  </div>
}

function FavouriteActions({ name, busy, onEdit, onRemove }) {
  return <div className="favourite-actions">
    <div className="favourite-desktop-actions">
      <button className="button button-small" type="button" aria-label={`Sửa ${name}`} disabled={busy} onClick={onEdit}><Icon name="edit" /></button>
      <button className="button button-small favourite-delete" type="button" aria-label={`Xóa ${name}`} disabled={busy} onClick={onRemove}><Icon name="delete" /></button>
    </div>
    <div className="favourite-mobile-actions"><RowMoreMenu label={`Tùy chọn ${name}`}>
      <button className="button button-small" type="button" disabled={busy} onClick={onEdit}><Icon name="edit" />Sửa</button>
      <button className="button button-small" type="button" disabled={busy} onClick={onRemove}><Icon name="delete" />Xóa</button>
    </RowMoreMenu></div>
  </div>
}

export default function Favourite({ trip, editable, busy, save, modal, initialList = 'checkIn', initialSearch = '' }) {
  const [list, setList] = useState(initialList)
  const [query, setQuery] = useState(initialSearch)
  const [newRowId, markRow] = useFlashRow()
  const searchId = useId()
  const checkIns = trip.checkIns ?? []
  const foodPlaces = trip.foodPlaces ?? []
  const checkIn = list === 'checkIn'

  function selectList(next) {
    if (next === list) return
    setQuery('')
    setList(next)
  }

  function persist(next, message, options) {
    return save({ ...trip, checkIns: next.checkIns ?? checkIns, foodPlaces: next.foodPlaces ?? foodPlaces }, message, options)
  }

  function openCheckIn(row) {
    const legacyFee = row?.fee && !Number.isSafeInteger(parseNumberInput(row.fee)) ? row.fee : ''
    modal.open(row ? 'Sửa địa điểm check-in' : 'Thêm địa điểm check-in', <EditorForm close={modal.close} submitLabel={row ? 'Lưu' : 'Thêm'} onSave={async data => {
      const place = fieldText(data.get('place'), 'Tên', 160, true)
      const location = fieldText(data.get('location'), 'Địa điểm', 160)
      const rawFee = String(data.get('fee') || '').trim()
      const amount = rawFee ? parseNumberInput(rawFee) : null
      if (rawFee && (!Number.isSafeInteger(amount) || amount < 0)) throw new Error('Nhập số tiền nguyên không âm bằng VND.')
      const fee = rawFee ? String(amount) : legacyFee
      const added = await Promise.all(selectedFiles(data, 'images').map(file => modal.upload(file)))
      const next = { ...row, id: row?.id ?? newId(), place, location, fee, photos: [...(row?.photos || []), ...added] }
      const checkInsNext = row ? checkIns.map(item => item.id === row.id ? next : item) : [...checkIns, next]
      if (!row) markRow(next.id)
      return persist({ checkIns: checkInsNext }, row ? 'Đã lưu địa điểm.' : 'Đã thêm địa điểm.', added.length ? { strictRevision: true } : undefined)
    }}>
      <Field label="Tên" required><input name="place" defaultValue={row?.place ?? ''} required maxLength={160} /></Field>
      <Field label="Địa điểm" optional><input name="location" defaultValue={row?.location ?? ''} maxLength={160} /></Field>
      <Field label="Giá (VND)" optional><NumberInput name="fee" defaultValue={legacyFee ? '' : row?.fee ?? ''} /></Field>
      <Field label="Ảnh địa điểm" optional><FilePicker name="images" accept={imageTypes} multiple /></Field>
      {legacyFee && <p className="field-help">Giá trước đây: {legacyFee}. Để trống để giữ nguyên.</p>}
    </EditorForm>)
  }

  function openFood(row) {
    const [opening, closing] = splitHours(row?.hours)
    const legacyHours = row?.hours && !opening ? row.hours : ''
    const legacyPrice = row?.priceText && !Number.isSafeInteger(parseNumberInput(row.priceText)) ? row.priceText : ''
    modal.open(row ? 'Sửa quán ăn uống' : 'Thêm quán ăn uống', <EditorForm close={modal.close} submitLabel={row ? 'Lưu' : 'Thêm'} onSave={async data => {
      const name = fieldText(data.get('name'), 'Tên', 120, true)
      const location = fieldText(data.get('location'), 'Địa điểm', 160)
      const rawPrice = String(data.get('priceText') || '').trim()
      const price = rawPrice ? parseNumberInput(rawPrice) : null
      if (rawPrice && (!Number.isSafeInteger(price) || price < 0)) throw new Error('Nhập số tiền nguyên không âm bằng VND.')
      const priceText = rawPrice ? String(price) : legacyPrice
      const start = String(data.get('opening') || '')
      const end = String(data.get('closing') || '')
      if (Boolean(start) !== Boolean(end)) throw new Error('Nhập cả giờ mở cửa và giờ đóng cửa.')
      const hours = start ? `${start} – ${end}` : legacyHours
      const eaten = data.get('eaten') === 'on'
      const added = await Promise.all(selectedFiles(data, 'images').map(file => modal.upload(file)))
      const next = withFoodPrice({ ...(row ?? { id: newId(), photos: [] }), name, location, hours, eaten }, { priceText, addPhotos: added })
      const foodNext = row ? foodPlaces.map(item => item.id === row.id ? next : item) : [...foodPlaces, next]
      if (!row) markRow(next.id)
      return persist({ foodPlaces: foodNext }, row ? 'Đã lưu quán.' : 'Đã thêm quán.')
    }}>
      <Field label="Tên" required><input name="name" defaultValue={row?.name ?? ''} required maxLength={120} /></Field>
      <Field label="Địa điểm" optional><input name="location" defaultValue={row?.location ?? ''} maxLength={160} /></Field>
      <Field label="Giá (VND)" optional><NumberInput name="priceText" defaultValue={legacyPrice ? '' : row?.priceText ?? ''} /></Field>
      {legacyPrice && <p className="field-help">Giá trước đây: {legacyPrice}. Để trống để giữ nguyên.</p>}
      <Field label="Ảnh thực đơn" optional><FilePicker name="images" accept={imageTypes} multiple /></Field>
      <div className="favourite-hours"><Field label="Giờ mở cửa" optional><input name="opening" type="time" defaultValue={opening} /></Field><Field label="Giờ đóng cửa" optional><input name="closing" type="time" defaultValue={closing} /></Field></div>
      {legacyHours && <p className="field-help">Giờ trước đây: {legacyHours}. Để trống để giữ nguyên.</p>}
      <label className="favourite-form-checkbox"><input name="eaten" type="checkbox" defaultChecked={Boolean(row?.eaten)} /> Đã ăn</label>
    </EditorForm>)
  }

  function removeRow(row) {
    const check = checkIn
    modal.open(check ? 'Xóa địa điểm?' : 'Xóa quán?', <EditorForm close={modal.close} submitLabel="Xóa" onSave={() => persist(
      check ? { checkIns: checkIns.filter(item => item.id !== row.id) } : { foodPlaces: foodPlaces.filter(item => item.id !== row.id) },
      'Đã xóa dòng.',
    )} />, `“${check ? row.place : row.name}” sẽ bị xóa.`)
  }

  function removePhoto(row, photo) {
    const items = checkIn ? checkIns : foodPlaces
    const field = checkIn ? 'checkIns' : 'foodPlaces'
    modal.open(checkIn ? 'Xóa ảnh địa điểm?' : 'Xóa ảnh thực đơn?', <EditorForm close={modal.close} submitLabel="Xóa ảnh" onSave={() =>
      save({ ...trip, [field]: items.map(item => item.id === row.id ? { ...item, photos: (item.photos || []).filter(image => image.id !== photo.id) } : item) }, 'Đã xóa ảnh.', { strictRevision: true, conflictMessage: 'Chuyến đi đã thay đổi. Đóng hộp thoại và kiểm tra lại ảnh trước khi lưu.' })
    } />, `Bạn có muốn xóa ảnh của “${checkIn ? row.place : row.name}”?`)
  }

  function addPhotos(row) {
    const items = checkIn ? checkIns : foodPlaces
    const field = checkIn ? 'checkIns' : 'foodPlaces'
    const photoLabel = checkIn ? 'Ảnh địa điểm' : 'Ảnh thực đơn'
    modal.open(`Thêm ${photoLabel.toLocaleLowerCase('vi')}`, <EditorForm close={modal.close} submitLabel="Thêm ảnh" onSave={async data => {
      const files = selectedFiles(data, 'images')
      if (!files.length) throw new Error('Chọn ít nhất một ảnh.')
      const photos = await Promise.all(files.map(file => modal.upload(file)))
      return save({ ...trip, [field]: items.map(item => item.id === row.id ? { ...item, photos: [...(item.photos || []), ...photos] } : item) }, 'Đã thêm ảnh.', { strictRevision: true })
    }}><Field label={photoLabel} required><FilePicker name="images" accept={imageTypes} multiple required /></Field></EditorForm>, checkIn ? row.place : row.name)
  }

  function toggleEaten(row) {
    return persist({ foodPlaces: foodPlaces.map(item => item.id === row.id ? { ...item, eaten: !item.eaten } : item) }, 'Đã cập nhật.')
  }

  const rows = checkIn ? checkIns : foodPlaces
  const visibleRows = filterByQuery(rows, query, row => favouriteSearchTexts(row, checkIn))
  const suggestions = suggestionValues(rows, row => favouriteSearchTexts(row, checkIn))
  return <div className="favourite-section">
    <div className="favourite-heading">
      <div><div className="favourite-title"><h2>Địa điểm yêu thích</h2><span className="favourite-count">{rows.length} {checkIn ? 'nơi' : 'quán'}</span></div>
        <p>Lưu lại những nơi cả nhóm muốn khám phá và trải nghiệm.</p></div>
      {editable && <div className="heading-actions sticky-add"><button type="button" className="button button-primary favourite-add" disabled={busy} onClick={() => checkIn ? openCheckIn() : openFood()}><Icon name="add" />{checkIn ? 'Thêm địa điểm' : 'Thêm quán'}</button></div>}
    </div>
    <div className="favourite-tabs" role="group" aria-label="Danh sách yêu thích">
      <button type="button" aria-pressed={checkIn} onClick={() => selectList('checkIn')}><Icon name="image" />Check-in <span>{checkIns.length}</span></button>
      <button type="button" aria-pressed={!checkIn} onClick={() => selectList('food')}><Icon name="favourite" />Ăn uống <span>{foodPlaces.length}</span></button>
    </div>
    <div key={checkIn ? 'checkIn' : 'food'} className="section-swap">
    <SectionSearch id={searchId} value={query} onChange={setQuery} suggestions={suggestions} placeholder={checkIn ? 'Tìm địa điểm' : 'Tìm quán ăn'} />
    {!rows.length ? <p className="empty-table-message">{checkIn ? 'Chưa có địa điểm check-in.' : 'Chưa có quán ăn uống.'}</p>
      : !visibleRows.length ? <p className="empty-table-message">{checkIn ? 'Không tìm thấy địa điểm check-in.' : 'Không tìm thấy quán ăn uống.'}</p>
      : <div className="favourite-grid">
      {visibleRows.map(row => {
        const name = checkIn ? row.place : row.name
        return <article className={`favourite-card${checkIn ? '' : ' favourite-food-card'}${newRowId === row.id ? ' motion-new-row' : ''}`} key={row.id}>
          <div className="favourite-card-top"><span className="favourite-card-icon"><Icon name={checkIn ? 'pin' : 'favourite'} /></span>
            <div className="favourite-card-controls">
              {editable && <FavouriteActions name={name} busy={busy} onEdit={() => checkIn ? openCheckIn(row) : openFood(row)} onRemove={() => removeRow(row)} />}</div>
          </div>
          <div className="favourite-card-content"><div className="favourite-name-row"><h3>{name}</h3>
            {!checkIn && (editable ? <label className={`favourite-eaten${row.eaten ? ' is-eaten' : ''}`}><input type="checkbox" aria-label={`Đã ăn ${row.name}`} checked={Boolean(row.eaten)} disabled={busy} onChange={() => toggleEaten(row)} /><span>{row.eaten ? 'Đã ăn' : 'Chưa ăn'}</span></label> : <span className={`favourite-eaten${row.eaten ? ' is-eaten' : ''}`}>{row.eaten ? 'Đã ăn' : 'Chưa ăn'}</span>)}</div>
            {row.location && <p>{row.location}</p>}
            {!checkIn && <div className="favourite-meta"><span><Icon name="expenses" />{displayPrice(row.priceText) || 'Chưa có giá'}</span><span><Icon name="clock" />{displayHours(row.hours) || 'Chưa có giờ hoạt động'}</span></div>}
            <MenuImages photos={row.photos} photoLabel={checkIn ? 'ảnh địa điểm' : 'ảnh thực đơn'} onOpen={index => modal.open(`${checkIn ? 'Ảnh địa điểm' : 'Ảnh thực đơn'} ${name}`, <MenuViewer photos={row.photos} initialIndex={index} name={name} photoLabel={checkIn ? 'Ảnh địa điểm' : 'Ảnh thực đơn'} onDelete={editable ? photo => removePhoto(row, photo) : undefined} busy={busy} />)} />
          </div>
          <div className="favourite-card-footer">
            {checkIn && <span className={/^miễn phí$/iu.test(String(row.fee || '').trim()) ? 'favourite-fee' : 'favourite-fee-plain'}><Icon name="expenses" />{displayPrice(row.fee) || 'Chưa có giá vé'}</span>}
            <div className="favourite-card-links">
              {editable && <button type="button" className="button button-small" disabled={busy} onClick={() => addPhotos(row)}><Icon name="add" />Thêm ảnh</button>}
              <MapLink source={checkIn ? checkInMapQuery(row.location || row.place) : foodMapQuery(row)} label={checkIn ? row.location || row.place : row.location || row.name} />
            </div>
          </div>
        </article>
      })}
    </div>}
    </div>
  </div>
}
