import { unzipSync } from 'fflate'
import { fitImage, ImageSizeError } from '../attachments/fit-image.ts'
import { validateTripWorkbookContainer, type ImportedWorkbook } from './trip-workbook.ts'
import { decodeWorkbookXml, localTag, walkWorkbookXml } from './workbook-xml.ts'

export const MAX_WORKBOOK_PICTURE_BYTES = 4_500_000
export const MAX_WORKBOOK_PICTURES = 100
export const MAX_TOTAL_WORKBOOK_PICTURE_BYTES = 12_000_000
// Pictures are shrunk to share this so the import fits in one serverless request.
export const MAX_UPLOAD_PICTURE_BYTES = 3_000_000
export const WORKBOOK_PICTURE_SHEETS = { 'Khách sạn': 'hotels', 'Ăn uống': 'foodPlaces', 'Chi phí': 'expenses' } as const

export type WorkbookPictureMime = 'image/png' | 'image/jpeg'
export type WorkbookPictureKey = typeof WORKBOOK_PICTURE_SHEETS[keyof typeof WORKBOOK_PICTURE_SHEETS]
export interface WorkbookPicture { key: WorkbookPictureKey; row: number; mime: WorkbookPictureMime; bytes: Uint8Array }
export class WorkbookPictureError extends Error {
  readonly code: 'imageUnsupported' | 'imageSheet' | 'imageRow' | 'imageCount' | 'imageType' | 'imageSize'
  readonly sheet?: string
  readonly row?: number
  constructor(code: WorkbookPictureError['code'], sheet?: string, row?: number) {
    super(code)
    this.name = 'WorkbookPictureError'
    this.code = code
    this.sheet = sheet
    this.row = row
  }
}

type Files = Record<string, Uint8Array>
type Attributes = Record<string, string>
interface Relationship { target: string; type: string; external: boolean }
type Relationships = Map<string, Relationship>
const workbookPath = 'xl/workbook.xml'
const officeNs = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/'
const strictOfficeNs = 'http://purl.oclc.org/ooxml/officeDocument/relationships/'
const partPaths = {
  worksheet: /^xl\/worksheets\/[\w.-]+\.xml$/,
  drawing: /^xl\/drawings\/[\w.-]+\.xml$/,
  image: /^xl\/media\/[\w.-]+\.(png|jpe?g)$/i,
}

function relationAttr(attributes: Attributes, name: string): string | undefined {
  return attributes['office:' + name] ?? attributes['strictOffice:' + name]
}

function readPart(files: Files, path: string, visit: Parameters<typeof walkWorkbookXml>[1]) {
  const bytes = Object.hasOwn(files, path) ? files[path] : undefined
  if (!bytes) throw new WorkbookPictureError('imageUnsupported')
  try { walkWorkbookXml(decodeWorkbookXml(bytes), visit) }
  catch (cause) {
    if (cause instanceof WorkbookPictureError) throw cause
    throw new WorkbookPictureError('imageUnsupported')
  }
}

function relsPath(part: string): string {
  const slash = part.lastIndexOf('/')
  return part.slice(0, slash + 1) + '_rels/' + part.slice(slash + 1) + '.rels'
}

function readRelationships(files: Files, part: string): Relationships {
  const found: Relationships = new Map()
  readPart(files, relsPath(part), { open(path, attributes) {
    if (path.length !== 2 || localTag(path[0]) !== 'Relationships' || localTag(path[1]) !== 'Relationship') return
    const { Id, Target, Type, TargetMode } = attributes
    if (!Id || !Target || !Type || found.has(Id)) throw new WorkbookPictureError('imageUnsupported')
    found.set(Id, { target: Target, type: Type, external: Boolean(TargetMode && TargetMode !== 'Internal') })
  } })
  return found
}

function targetPart(from: string, rel: Relationship | undefined, kind: keyof typeof partPaths): string | null {
  if (!rel || rel.external || (rel.type !== officeNs + kind && rel.type !== strictOfficeNs + kind) ||
      !/^\/?[\w./-]+$/.test(rel.target) || rel.target.startsWith('//')) return null
  const path = rel.target.startsWith('/') ? [] : from.split('/').slice(0, -1)
  for (const segment of rel.target.split('/')) {
    if (!segment || segment === '.') continue
    if (segment === '..') {
      if (!path.length) return null
      path.pop()
    } else path.push(segment)
  }
  const resolved = path.join('/')
  return partPaths[kind].test(resolved) ? resolved : null
}

function imageMime(bytes: Uint8Array): WorkbookPictureMime | null {
  if (bytes.length > MAX_WORKBOOK_PICTURE_BYTES) return null
  const matches = (expected: number[], offset = 0) =>
    expected.every((value, index) => bytes[offset + index] === value)
  if (bytes.length >= 24 && matches([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png'
  if (bytes.length >= 12 && matches([0xff, 0xd8, 0xff]) && matches([0xff, 0xd9], bytes.length - 2)) return 'image/jpeg'
  return null
}

function embeddedRows(files: Files, part: string, sheetName: string) {
  const anchors: { zeroBasedRow: number; embed: string }[] = []
  let row: string | undefined
  let image: string | undefined
  let currentAnchor = false
  const unsupported = () => { throw new WorkbookPictureError('imageUnsupported', sheetName) }
  readPart(files, part, {
    open(path, attributes) {
      const tag = localTag(path.at(-1)!)
      const parent = localTag(path.at(-2) ?? '')
      if (path.length === 1 && tag !== 'wsDr') unsupported()
      if (path.length === 2) {
        if (tag !== 'oneCellAnchor' && tag !== 'twoCellAnchor') unsupported()
        currentAnchor = true
        row = image = undefined
      }
      if (!currentAnchor) return
      if (['graphicFrame', 'sp', 'grpSp', 'cxnSp', 'contentPart'].includes(tag)) unsupported()
      if (tag === 'row' && parent === 'from' && path.length === 4) {
        if (row !== undefined) unsupported()
        row = ''
      }
      if (tag === 'blip' && parent === 'blipFill') {
        if (image !== undefined || relationAttr(attributes, 'link')) unsupported()
        image = relationAttr(attributes, 'embed')
        if (!image) unsupported()
      }
    },
    text(path, value) {
      if (localTag(path.at(-1) ?? '') === 'row' && localTag(path.at(-2) ?? '') === 'from' && path.length === 4) row += value
    },
    close(path) {
      if (path.length !== 2) return
      if (row === undefined || !/^\d{1,7}$/.test(row.trim()) || !image) return unsupported()
      anchors.push({ zeroBasedRow: Number(row.trim()), embed: image })
      currentAnchor = false
    },
  })
  return anchors
}

export function extractWorkbookImages(bytes: Uint8Array, imported: ImportedWorkbook): WorkbookPicture[] {
  validateTripWorkbookContainer(bytes, { allowImages: true })
  let files: Files
  try { files = unzipSync(bytes) } catch { throw new WorkbookPictureError('imageUnsupported') }
  const parts = Object.keys(files).filter(path => !path.endsWith('/') && /^xl\/(?:drawings|media)\//i.test(path))
  if (!parts.length) return []
  const used = new Set<string>()
  const workbookRelations = readRelationships(files, workbookPath)
  const pictures: WorkbookPicture[] = []
  const receipts = new Set<number>()
  let bytesUsed = 0
  const worksheets: { name: string; path: string }[] = []
  readPart(files, workbookPath, { open(path, attributes) {
    if (localTag(path.at(-1)!) !== 'sheet' || localTag(path.at(-2) ?? '') !== 'sheets') return
    const name = attributes.name
    const id = relationAttr(attributes, 'id')
    const resolved = id && targetPart(workbookPath, workbookRelations.get(id), 'worksheet')
    if (!name || !resolved) throw new WorkbookPictureError('imageUnsupported')
    worksheets.push({ name, path: resolved })
  } })

  for (const { name, path } of worksheets) {
    const drawingRefs: string[] = []
    readPart(files, path, { open(tags, attributes) {
      const tag = localTag(tags.at(-1)!)
      if (tag === 'drawing') {
        const ref = relationAttr(attributes, 'id')
        if (!ref || localTag(tags.at(-2) ?? '') !== 'worksheet') throw new WorkbookPictureError('imageUnsupported', name)
        drawingRefs.push(ref)
      }
    } })
    if (!drawingRefs.length) continue
    const key = Object.hasOwn(WORKBOOK_PICTURE_SHEETS, name) ? WORKBOOK_PICTURE_SHEETS[name as keyof typeof WORKBOOK_PICTURE_SHEETS] : undefined
    if (!key || imported.sourceSheets[key] !== name) throw new WorkbookPictureError('imageSheet', name)
    const rows = new Set(imported.sheets[key]?.map(entry => entry.row))
    const worksheetRels = readRelationships(files, path)
    for (const drawingRef of drawingRefs) {
      const part = targetPart(path, worksheetRels.get(drawingRef), 'drawing')
      if (!part || used.has(part)) throw new WorkbookPictureError('imageUnsupported', name)
      used.add(part)
      used.add(relsPath(part))
      const drawingRelationships = readRelationships(files, part)
      for (const { zeroBasedRow, embed } of embeddedRows(files, part, name)) {
        const row = zeroBasedRow + 1
        if (!rows.has(row)) throw new WorkbookPictureError('imageRow', name, row)
        const asset = targetPart(part, drawingRelationships.get(embed), 'image')
        if (!asset || !Object.hasOwn(files, asset)) throw new WorkbookPictureError('imageUnsupported', name, row)
        const contents = files[asset]
        const mime = imageMime(contents)
        if (!mime) throw new WorkbookPictureError('imageType', name, row)
        if (pictures.length >= MAX_WORKBOOK_PICTURES || bytesUsed + contents.length > MAX_TOTAL_WORKBOOK_PICTURE_BYTES ||
            (key === 'expenses' && receipts.has(row))) throw new WorkbookPictureError('imageCount', name, row)
        if (key === 'expenses') receipts.add(row)
        bytesUsed += contents.length
        used.add(asset)
        pictures.push({ key, row, mime, bytes: contents })
      }
    }
  }
  if (parts.some(path => !used.has(path))) throw new WorkbookPictureError('imageUnsupported')
  return pictures
}

export async function fitWorkbookPictures(pictures: WorkbookPicture[], fit = fitImage): Promise<WorkbookPicture[]> {
  // Smallest first, so what a small picture leaves unused goes to the larger ones.
  const order = pictures.map((_, index) => index).sort((a, b) => pictures[a].bytes.length - pictures[b].bytes.length)
  const fitted = [...pictures]
  let remaining = MAX_UPLOAD_PICTURE_BYTES
  for (const [done, index] of order.entries()) {
    const picture = pictures[index]
    const share = Math.floor(remaining / (order.length - done))
    try {
      const result = await fit(new Blob([picture.bytes.slice()], { type: picture.mime }), picture.mime, share)
      const bytes = new Uint8Array(await result.blob.arrayBuffer())
      fitted[index] = { ...picture, mime: result.mimeType, bytes }
      remaining -= bytes.length
    } catch (cause) {
      throw new WorkbookPictureError(cause instanceof ImageSizeError ? 'imageSize' : 'imageType')
    }
  }
  return fitted
}
