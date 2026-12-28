import { useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { FileSpreadsheet } from 'lucide-react'
import { ApiError, tripApi } from '@/shared/lib/api'
import type { Trip, WorkbookAttachmentUpload } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/shared/ui/dialog'
import { excelImportCopy } from './excel-import-copy'
import { ExcelWorkbookError, type ImportMode } from './itinerary-workbook'
import { MAX_TRIP_WORKBOOK_BYTES, makeTripWorkbookTemplate, parseTripWorkbook, TripWorkbookError, validateTripWorkbookContainer } from './trip-workbook'
import { extractWorkbookImages, fitWorkbookPictures, WorkbookPictureError, type WorkbookPicture } from './workbook-images'
import { workbookCanSubmit } from './workbook-confirmation'

type Parsed = ReturnType<typeof parseTripWorkbook>
type WorkbookIssue = { code: string; sheet?: string; row?: number }

function workbookIssue(error: unknown): WorkbookIssue {
  if (error instanceof ExcelWorkbookError || error instanceof TripWorkbookError || error instanceof WorkbookPictureError) return error
  return { code: 'file' }
}

function encodePicture(picture: WorkbookPicture): WorkbookAttachmentUpload {
  if (picture.mime !== 'image/png' && picture.mime !== 'image/jpeg') throw new WorkbookPictureError('imageType')
  // Chunk at three-byte multiples so each piece joins as one base64 value.
  const parts: string[] = []
  for (let cursor = 0; cursor < picture.bytes.length; cursor += 24_576) {
    parts.push(btoa(String.fromCharCode(...picture.bytes.subarray(cursor, cursor + 24_576))))
  }
  return { sheet: picture.key, row: picture.row, mimeType: picture.mime, dataBase64: parts.join('') }
}

export function ExcelImportDialog({ tripId, revision, onImported, open: openProp, onOpenChange }: {
  tripId: string
  revision: number
  onImported: (updated: Trip) => void
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  const { language } = useLanguage()
  const copy = excelImportCopy[language]
  const fileId = useId()
  const modeId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const readingVersion = useRef(0)
  const busy = useRef(false)
  const controlled = openProp !== undefined
  const [internalOpen, setInternalOpen] = useState(false)
  const open = controlled ? openProp : internalOpen
  const [mode, setMode] = useState<ImportMode>('append')
  const [preview, setPreview] = useState<{ workbook: Parsed; pictures: WorkbookPicture[]; revision: number; name: string }>()
  const [confirmed, setConfirmed] = useState(false)
  const [reading, setReading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()
  const stale = !!preview && preview.revision !== revision
  const [reloadRequired, setReloadRequired] = useState(false)
  const locked = stale || reloadRequired
  const sheets = preview?.workbook.sheets
  const ready = workbookCanSubmit(mode, sheets, confirmed)

  function openChanged(next: boolean) {
    if (busy.current) return
    if (!next) {
      readingVersion.current += 1
      setPreview(undefined)
      setConfirmed(false)
      setReading(false)
      setError(undefined)
      setMode('append')
    }
    onOpenChange?.(next)
    if (!controlled) setInternalOpen(next)
  }

  async function downloadTemplate() {
    setError(undefined)
    try {
      const { default: writeWorkbook } = await import('write-excel-file/browser')
      await writeWorkbook(makeTripWorkbookTemplate(language)).toFile('TripPlan-template.xlsx')
    } catch {
      setError(copy.downloadError)
    }
  }

  async function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const version = ++readingVersion.current
    const file = event.currentTarget.files?.[0]
    setError(undefined)
    setPreview(undefined)
    setConfirmed(false)
    if (!file) { setReading(false); return }
    setReading(true)
    try {
      if (!file.name.toLowerCase().endsWith('.xlsx') || file.size < 22 || file.size > MAX_TRIP_WORKBOOK_BYTES) {
        throw new ExcelWorkbookError('file')
      }
      const bytes = new Uint8Array(await file.arrayBuffer())
      validateTripWorkbookContainer(bytes, { allowImages: true })
      const { default: readWorkbook } = await import('read-excel-file/browser')
      const workbook = parseTripWorkbook(await readWorkbook(bytes))
      const pictures = await fitWorkbookPictures(extractWorkbookImages(bytes, workbook))
      if (version === readingVersion.current) setPreview({ workbook, pictures, revision, name: file.name })
    } catch (cause) {
      if (version === readingVersion.current) {
        if (inputRef.current) inputRef.current.value = ''
        const issue = workbookIssue(cause)
        setError((issue.sheet ? copy.location(issue.sheet, issue.row) : '') + (copy.errors[issue.code] ?? copy.requestError))
      }
    } finally {
      if (version === readingVersion.current) setReading(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy.current || locked || !ready || !preview || !sheets || reading) return
    busy.current = true
    setSaving(true)
    setError(undefined)
    try {
      const updated = await tripApi.importWorkbook(tripId, {
        mode, expectedRevision: preview.revision, sheets,
        ...(preview.pictures.length ? { attachments: preview.pictures.map(encodePicture) } : {}),
      })
      if (!updated || updated.id !== tripId || !Array.isArray(updated.days) ||
        (updated.access !== 'owner' && updated.access !== 'editor')) throw new Error('Unexpected workbook import response')
      onImported(updated)
      busy.current = false
      openChanged(false)
    } catch (cause) {
      setConfirmed(false)
      const status = cause instanceof ApiError ? cause.status : 0
      if (status === 409 || ![401, 403, 404, 413, 422].includes(status)) setReloadRequired(true)
      if (status === 422 && cause instanceof ApiError) {
        const detail = cause.detail
        if (detail && typeof detail === 'object' && 'sheet' in detail && typeof detail.sheet === 'string' &&
          Object.hasOwn(preview.workbook.sourceSheets, detail.sheet)) {
          const sheet = preview.workbook.sourceSheets[detail.sheet as keyof Parsed['sourceSheets']]
          const row = 'row' in detail && typeof detail.row === 'number' && Number.isSafeInteger(detail.row) ? detail.row : undefined
          const code = 'code' in detail && typeof detail.code === 'string' ? detail.code : ''
          setError((sheet ? copy.location(sheet, row) : '') + (Object.hasOwn(copy.errors, code) ? copy.errors[code] : copy.requestError))
        } else setError(copy.requestError)
      } else if (status !== 409) {
        setError(status === 401 || status === 403 ? copy.sessionError : status === 404 ? copy.requestError : status === 413 ? copy.payloadTooLarge : copy.serverError)
      }
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  return <Dialog open={open} onOpenChange={openChanged}>
    {!controlled && <DialogTrigger asChild><Button type="button" variant="outline" className="min-h-11 border-border">
      <FileSpreadsheet aria-hidden="true" />{copy.trigger}
    </Button></DialogTrigger>}
    <DialogContent className="top-auto bottom-0 max-h-[92dvh] max-w-full translate-y-0 gap-3 overflow-y-auto overscroll-contain scroll-pb-20 rounded-t-2xl rounded-b-none bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:top-1/2 sm:bottom-auto sm:max-w-[29rem] sm:-translate-y-1/2 sm:rounded-2xl sm:p-6" showCloseButton={!saving}
      closeLabel={copy.close} onEscapeKeyDown={e => { if (busy.current) e.preventDefault() }}
      onPointerDownOutside={e => { if (busy.current || reading || preview) e.preventDefault() }}>
      <DialogHeader className="pr-9 text-left">
        <DialogTitle className="text-xl font-medium">{copy.title}</DialogTitle>
        <DialogDescription>{copy.description}</DialogDescription>
      </DialogHeader>
      <form className="grid min-w-0 gap-2.5" onSubmit={submit}>
        <Button type="button" variant="outline" className="min-h-11 w-fit" disabled={saving} onClick={downloadTemplate}>{copy.download}</Button>
        <fieldset className="grid gap-2" disabled={saving || locked}>
          <legend className="sr-only">{copy.mode}</legend>
          {(['replace', 'append'] as const).map(option => <label key={option}
            className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border-2 px-3 py-2 ${option === mode ? 'border-primary bg-primary/10' : 'border-border'}`}>
            <input name={modeId} type="radio" checked={mode === option} value={option} className="size-4 accent-primary"
              onChange={() => { setMode(option); setConfirmed(false); setError(undefined) }} />
            <span className="grid text-sm"><strong>{copy[option]}</strong>
              <span className={option === 'replace' ? 'text-destructive' : 'text-muted-foreground'}>
                {option === 'replace' ? copy.replaceHint : copy.appendHint}</span></span>
          </label>)}
        </fieldset>
        <label htmlFor={fileId} className="relative flex min-h-14 cursor-pointer items-center justify-center gap-3 overflow-hidden rounded-lg border border-dashed border-border px-3 py-2 text-sm focus-within:ring-2 focus-within:ring-ring">
          <input ref={inputRef} id={fileId} type="file" name="workbook" disabled={saving || locked}
            className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={chooseFile} />
          <FileSpreadsheet size={18} aria-hidden="true" />
          <span className="pointer-events-none min-w-0"><strong>{copy.file}</strong><span className="block truncate text-muted-foreground">{preview?.name ?? copy.fileHint}</span></span>
        </label>
        {reading && <p role="status" className="text-sm">{copy.loading}</p>}
        {saving && <p role="status" className="text-sm">{copy.saving}</p>}
        {(error || locked) && <p role="alert" className="wrap-break-word rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error ?? copy.conflictError}</p>}
        {preview && sheets && <section className="rounded-lg border border-border bg-muted/60 p-3 text-sm">
          <h3 aria-live="polite" className="font-semibold">{copy.preview}</h3>
          <ul className="mt-1 grid gap-1 sm:grid-cols-2 sm:gap-x-4">
            {Object.entries(preview.workbook.sourceSheets).map(([key, label]) => {
              const rows = sheets[key as keyof Parsed['sheets']]
              return rows && <li key={key} className="flex flex-wrap justify-between gap-x-2">
                <span>{label}</span><span>{copy.count(rows.length)}</span>
                {!rows.length && mode === 'replace' && <span className="w-full text-destructive">{copy.cleared}</span>}
              </li>
            })}
          </ul>
          {Object.keys(sheets).length < 8 && <p className="mt-2 text-muted-foreground">{copy.omitted}</p>}
          {mode === 'replace' && sheets.activities && <p className="mt-2 text-destructive">{copy.unlink}</p>}
          {preview.pictures.length > 0 && <p className="mt-2 font-medium">{copy.images(preview.pictures.length)}</p>}
          {!workbookCanSubmit(mode, sheets, true) && <p className="mt-2 text-muted-foreground">{copy.errors.empty}</p>}
          <label className="mt-1.5 flex min-h-11 cursor-pointer items-center gap-2 font-medium">
            <input type="checkbox" className="size-4 shrink-0 accent-primary" checked={confirmed} disabled={saving || locked}
              onChange={e => setConfirmed(e.target.checked)} />{copy.confirm}
          </label>
        </section>}
        <DialogFooter className="sticky bottom-0 z-10 grid grid-cols-2 gap-2 rounded-lg bg-card pt-2">
          <DialogClose asChild><Button type="button" variant="outline" className="min-h-11" disabled={saving}>{copy.cancel}</Button></DialogClose>
          {locked ? <Button type="button" className="min-h-11" onClick={() => window.location.reload()}>{copy.reloadTrip}</Button>
            : <Button type="submit" className="min-h-11" disabled={saving || reading || !ready}>{mode === 'replace' ? copy.submitReplace : copy.submitAppend}</Button>}
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}
