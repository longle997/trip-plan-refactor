import { useRef, useState } from 'react'
import { EditorForm } from './ui.jsx'
import Icon from './Icons.jsx'
import { applyTripData, parseWorkbook, previewLines, templateSheets } from './excelImport.js'
import { imageCounts, listMappedPictures } from './excelDrawings.js'

const maxFileSize = 25 * 1024 * 1024
const accept = '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

export default function ExcelImport({ trip, save, close, upload }) {
  const [parsed, setParsed] = useState(null)
  const [pictures, setPictures] = useState(null)
  const [counts, setCounts] = useState({})
  const [mode, setMode] = useState('replace')
  const [failure, setFailure] = useState('')
  const [loading, setLoading] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [fileName, setFileName] = useState('')
  const request = useRef(0)

  async function download() {
    try {
      setFailure('')
      const { default: writeExcelFile } = await import('write-excel-file/browser')
      await writeExcelFile(templateSheets()).toFile('TripPlan-mau-nhap.xlsx')
    } catch { setFailure('Không thể tải mẫu. Vui lòng thử lại.') }
  }
  function chooseMode(next) {
    setMode(next)
    setConfirmed(false)
  }
  async function choose(event) {
    const token = ++request.current
    const file = event.target.files?.[0]
    setParsed(null); setPictures(null); setCounts({}); setConfirmed(false); setFailure(''); setFileName('')
    if (!file) { setLoading(''); return }
    if (!file.name.toLowerCase().endsWith('.xlsx') || file.size > maxFileSize) {
      event.target.value = ''
      setLoading(''); setFailure('Chọn tệp .xlsx không lớn hơn 25 MB.'); return
    }
    setFileName(file.name)
    setLoading('Đang kiểm tra tệp…')
    try {
      const { default: readExcelFile } = await import('read-excel-file/browser')
      const bytes = new Uint8Array(await file.arrayBuffer())
      const imported = parseWorkbook(await readExcelFile(file))
      const mapped = listMappedPictures(bytes, imported)
      if (token === request.current) {
        setParsed(imported)
        setPictures(mapped)
        setCounts(imageCounts(mapped))
      }
    } catch (error) {
      if (token === request.current) setFailure(error.message || 'Không thể đọc tệp Excel. Hãy kiểm tra lại mẫu.')
    } finally { if (token === request.current) setLoading('') }
  }
  async function uploaded() {
    const assets = { hotels: {}, foodPlaces: {}, expenses: {} }
    for (const key of ['hotels', 'foodPlaces', 'expenses']) {
      for (const [index, list] of Object.entries(pictures?.[key] || {})) {
        assets[key][index] = []
        for (const picture of list) assets[key][index].push(await upload(new File([picture.bytes], picture.name, { type: picture.type })))
      }
    }
    return assets
  }
  const append = mode === 'append'
  return <EditorForm className="excel-import" close={close} submitLabel={append ? 'Xác nhận thêm' : 'Xác nhận thay thế'} onSave={async () => {
    if (loading || !parsed) throw new Error('Chọn một tệp hợp lệ trước khi nhập.')
    if (!confirmed) throw new Error(append ? 'Xác nhận thêm dữ liệu trước khi nhập.' : 'Xác nhận thay thế dữ liệu trước khi nhập.')
    setLoading('Đang tải ảnh…')
    try {
      await save(applyTripData(trip, parsed, { mode, pictures: await uploaded() }), 'Đã nhập dữ liệu từ Excel.', { strictRevision: true })
    } finally { setLoading('') }
  }}>
    <p className="excel-import-help">Tải mẫu, điền dữ liệu, rồi xóa các trang tính không muốn đổi. Chèn ảnh vào dòng dữ liệu của Khách sạn, Ăn uống (nhiều ảnh) và Chi phí (một ảnh hóa đơn). Nhập ngày theo YYYY-MM-DD và giờ theo HH:MM; định dạng số điện thoại dạng văn bản để giữ số 0 đầu.</p>
    <button type="button" className="button excel-import-template" onClick={download}>Tải mẫu Excel</button>
    <fieldset className="excel-import-modes">
      <legend className="visually-hidden">Cách nhập</legend>
      <label className={`excel-import-mode${!append ? ' is-selected' : ''}`}>
        <input type="radio" name="import-mode" value="replace" checked={!append} onChange={() => chooseMode('replace')} />
        <span className="excel-import-mode-copy">
          <span className="excel-import-mode-title">Thay thế</span>
          <span className="excel-import-mode-hint is-risk">Xóa dữ liệu hiện tại trên các trang tính có trong tệp.</span>
        </span>
      </label>
      <label className={`excel-import-mode${append ? ' is-selected' : ''}`}>
        <input type="radio" name="import-mode" value="append" checked={append} onChange={() => chooseMode('append')} />
        <span className="excel-import-mode-copy">
          <span className="excel-import-mode-title">Thêm vào</span>
          <span className="excel-import-mode-hint">Giữ dữ liệu cũ, chỉ thêm dòng mới.</span>
        </span>
      </label>
    </fieldset>
    <label className={`excel-import-file${fileName ? ' has-file' : ''}`}>
      <input type="file" accept={accept} onChange={choose} />
      <Icon name="custom" />
      <span className="excel-import-file-copy">
        <span className="excel-import-file-title">{fileName || 'Chọn tệp Excel .xlsx'}</span>
        <span className="excel-import-file-hint">Tối đa 25 MB</span>
      </span>
    </label>
    {loading && <p className="excel-import-status" role="status">{loading}</p>}
    {failure && <p className="form-error" role="alert">{failure}</p>}
    {parsed && <div className="excel-import-preview" aria-live="polite">
      <p><strong>Dữ liệu trong tệp:</strong> {previewLines(parsed, mode, counts).join(' · ')}</p>
      <p><strong>Lưu ý:</strong> Chỉ các trang tính có trong tệp mới bị {append ? 'thêm' : 'thay thế'}. Trang tính trống trên chế độ thay thế sẽ xóa nhóm đó. Ảnh trong tệp được tải lên cho Khách sạn, Ăn uống và hóa đơn Chi phí. Tên chuyến đi, quyền chia sẻ và mục tùy chỉnh được giữ lại.{trip.fund && ' Quỹ được giữ lại và số dư sẽ tính lại theo chi phí mới.'}</p>
      <label className="excel-import-confirm"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} /> {append ? 'Tôi hiểu và đồng ý thêm dữ liệu từ các trang tính có trong tệp.' : 'Tôi hiểu và đồng ý thay thế dữ liệu trên các trang tính có trong tệp.'}</label>
    </div>}
  </EditorForm>
}
