import { Parser } from 'saxen'

const namespaces = {
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships': 'office',
  'http://purl.oclc.org/ooxml/officeDocument/relationships': 'strictOffice',
  'http://schemas.openxmlformats.org/package/2006/relationships': 'package',
  'http://schemas.openxmlformats.org/spreadsheetml/2006/main': 'sheet',
  'http://purl.oclc.org/ooxml/spreadsheetml/main': 'strictSheet',
}
export class InvalidWorkbookXml extends Error {}
export const localTag = (name: string) => name.slice(name.lastIndexOf(':') + 1)

export function decodeWorkbookXml(bytes: Uint8Array): string {
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? 'utf-16le'
    : bytes[0] === 0xfe && bytes[1] === 0xff ? 'utf-16be' : 'utf-8'
  return new TextDecoder(encoding, { fatal: true }).decode(bytes)
}

export function walkWorkbookXml(xml: string, handlers: {
  open?: (path: readonly string[], attributes: Record<string, string>) => void
  text?: (path: readonly string[], content: string) => void
  close?: (path: readonly string[]) => void
}) {
  const invalid = () => { throw new InvalidWorkbookXml('Unsupported workbook XML') }
  const path: string[] = []
  let roots = 0
  const parser = new Parser().ns(namespaces)
  parser.on('error', invalid)
  parser.on('warn', invalid)
  // Saxen does not fetch resources. Reject DTD and related declarations entirely.
  parser.on('attention', invalid)
  parser.on('openTag', (name, attributes, decode) => {
    if ((!path.length && ++roots > 1) || path.length >= 64) return invalid()
    path.push(name)
    if (handlers.open) handlers.open(path, Object.fromEntries(Object.entries(attributes()).map(([key, value]) => [key, decode(value)])))
  })
  parser.on('text', (value, decode) => handlers.text?.(path, decode(value)))
  parser.on('closeTag', name => {
    if (path.at(-1) !== name) return invalid()
    handlers.close?.(path)
    path.pop()
  })
  parser.parse(xml)
  if (roots !== 1 || path.length) return invalid()
}

export function limitWorksheetAddresses(xml: string, maxRows: number, maxColumns: number) {
  let rows = 0
  let cells = 0
  const invalid = () => { throw new InvalidWorkbookXml('Invalid worksheet bounds') }
  walkWorkbookXml(xml, { open(path, attributes) {
    const tag = localTag(path.at(-1)!)
    if (tag === 'row' && localTag(path.at(-2) ?? '') === 'sheetData') {
      if (++rows > maxRows) return invalid()
      if (Object.hasOwn(attributes, 'r') && (!/^[1-9]\d*$/.test(attributes.r) || Number(attributes.r) > maxRows)) return invalid()
      cells = 0
    } else if (tag === 'c' && localTag(path.at(-2) ?? '') === 'row') {
      if (++cells > maxColumns) return invalid()
      if (!Object.hasOwn(attributes, 'r')) return
      const parts = /^([A-Z]{1,3})([1-9]\d*)$/.exec(attributes.r)
      if (!parts) return invalid()
      let column = 0
      for (const char of parts[1]) column = column * 26 + char.charCodeAt(0) - 64
      if (column > maxColumns || Number(parts[2]) > maxRows) return invalid()
    }
  } })
}
