import { unzipSync } from 'fflate'

const decoder = new TextDecoder('utf-8')
export const pictureSheets = { 'Khách sạn': 'hotels', 'Ăn uống': 'foodPlaces', 'Chi phí': 'expenses' }
export const maxPictureBytes = 4_500_000

function decode(files, path) {
  const bytes = files[path]
  return bytes ? decoder.decode(bytes) : ''
}

function join(fromFile, target) {
  const dir = fromFile.split('/').slice(0, -1)
  for (const part of target.replace(/^\//, '').split('/')) {
    if (part === '..') dir.pop()
    else if (part && part !== '.') dir.push(part)
  }
  return dir.join('/')
}

function resolveRel(relsFile, target) {
  if (!target) return ''
  if (target.startsWith('/')) return target.replace(/^\/+/, '')
  return join(relsFile.replace(/\/_rels\/[^/]+$/, '/part'), target)
}

function relationships(xml) {
  const map = {}
  for (const match of xml.matchAll(/<Relationship\b([^>]*)\/?>/g)) {
    const id = /Id="([^"]+)"/.exec(match[1])?.[1]
    const target = /Target="([^"]+)"/.exec(match[1])?.[1]
    if (id && target) map[id] = target
  }
  return map
}

export function detectImage(bytes) {
  if (!bytes || bytes.length > maxPictureBytes) throw new Error('Chọn ảnh JPG, PNG, WebP hoặc GIF tối đa 4,5 MB.')
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return { type: 'image/png', ext: 'png' }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return { type: 'image/jpeg', ext: 'jpg' }
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return { type: 'image/gif', ext: 'gif' }
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return { type: 'image/webp', ext: 'webp' }
  throw new Error('Chọn ảnh JPG, PNG, WebP hoặc GIF tối đa 4,5 MB.')
}

export function imageCounts(grouped) {
  const count = key => Object.values(grouped?.[key] || {}).reduce((n, list) => n + list.length, 0)
  return { hotels: count('hotels'), foodPlaces: count('foodPlaces'), expenses: count('expenses') }
}

export function listMappedPictures(zipBytes, imported) {
  const files = unzipSync(zipBytes)
  const workbook = decode(files, 'xl/workbook.xml')
  const workbookRels = relationships(decode(files, 'xl/_rels/workbook.xml.rels'))
  const grouped = { hotels: {}, foodPlaces: {}, expenses: {} }
  for (const match of workbook.matchAll(/<(?:\w+:)?sheet\b([^>]*)\/?>/g)) {
    const name = /name="([^"]+)"/.exec(match[1])?.[1]
    const rid = / r:id="([^"]+)"/.exec(match[1])?.[1]
    const key = pictureSheets[name]
    if (!key || !imported || !Object.prototype.hasOwnProperty.call(imported, key) || !rid) continue
    const sheetTarget = workbookRels[rid]
    if (!sheetTarget) continue
    const sheetPath = resolveRel('xl/_rels/workbook.xml.rels', sheetTarget)
    const relPath = sheetPath.replace(/\/([^/]+)$/, '/_rels/$1.rels')
    const drawingTarget = Object.values(relationships(decode(files, relPath))).find(target => /drawing/i.test(target))
    if (!drawingTarget) continue
    const drawingPath = resolveRel(relPath, drawingTarget)
    const drawingXml = decode(files, drawingPath)
    const drawingRelPath = drawingPath.replace(/\/([^/]+)$/, '/_rels/$1.rels')
    const mediaRels = relationships(decode(files, drawingRelPath))
    for (const block of drawingXml.matchAll(/<(?:\w+:)?(oneCellAnchor|twoCellAnchor)\b[\s\S]*?<\/(?:\w+:)?\1>/g)) {
      const row = Number(/<(?:\w+:)?row>(\d+)/.exec(block[0])?.[1])
      const embed = /(?:r:)?embed="([^"]+)"/.exec(block[0])?.[1]
      const dataIndex = row - 1
      if (!Number.isInteger(row) || dataIndex < 0 || dataIndex >= imported[key].length || !embed) continue
      const mediaPath = resolveRel(drawingRelPath, mediaRels[embed] || '')
      const bytes = files[mediaPath]
      let kind
      try { kind = detectImage(bytes) }
      catch (error) { throw new Error(`${name}, dòng ${dataIndex + 2}: ${error.message}`) }
      const list = grouped[key][dataIndex] || (grouped[key][dataIndex] = [])
      list.push({ bytes, type: kind.type, name: `anh-${dataIndex + 1}.${kind.ext}` })
    }
  }
  for (const [index, pics] of Object.entries(grouped.expenses)) {
    if (pics.length > 1) throw new Error(`Chi phí, dòng ${Number(index) + 2}: chỉ một ảnh hóa đơn.`)
  }
  return grouped
}
