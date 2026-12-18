import { EditorForm, Field, FilePicker } from './ui.jsx'
import SecureImage from './SecureImage.jsx'
import travelMap from './assets/travel-map.png'

export default function TripCover({ trip, editable, busy, modal, update }) {
  const image = trip.coverImage?.url ? trip.coverImage : null
  function editCover() {
    modal.open(image ? 'Đổi ảnh chuyến đi' : 'Thêm ảnh chuyến đi', <EditorForm close={modal.close} submitLabel="Lưu ảnh" onSave={async data => {
      const file = data.get('image')
      if (!file || typeof file === 'string' || !file.size) throw new Error('Chọn ảnh chuyến đi.')
      const coverImage = await modal.upload(file)
      await update({ ...trip, coverImage }, 'Đã cập nhật ảnh chuyến đi.')
    }}>
      <Field label="Ảnh chuyến đi" required><FilePicker name="image" accept="image/jpeg,image/png,image/webp,image/gif" required /></Field>
      <p className="field-help">Ảnh JPG, PNG, WebP hoặc GIF tối đa 4,5 MB.</p>
    </EditorForm>)
  }
  function resetCover() {
    modal.open('Dùng ảnh mặc định?', <EditorForm close={modal.close} submitLabel="Dùng ảnh mặc định" onSave={() =>
      update({ ...trip, coverImage: null }, 'Đã dùng ảnh mặc định.')
    } />, 'Ảnh chuyến đi sẽ được thay bằng hình minh họa mặc định.')
  }
  return <div className="trip-cover">
    <SecureImage className="trip-summary-map" src={image?.url || travelMap} alt={image ? `Ảnh chuyến đi ${trip.title}` : ''} />
    {!image && <p className="map-caption">Bản đồ minh họa</p>}
    {editable && <div className="trip-cover-actions">
      <button type="button" className="button button-small" disabled={busy} onClick={editCover}>{image ? 'Đổi ảnh' : 'Thêm ảnh'}</button>
      {image && <button type="button" className="button button-small" disabled={busy} onClick={resetCover}>Dùng ảnh mặc định</button>}
    </div>}
  </div>
}
