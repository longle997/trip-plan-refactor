import { useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Download, FileSpreadsheet } from 'lucide-react'
import type { Trip, TripDay } from '@/shared/lib/contracts'
import { formatDate } from '@/shared/lib/dates'
import { useLanguage } from '@/shared/lib/i18n'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { excelImportCopy } from './excel-import-copy'
import {
  ExcelWorkbookError, MAX_WORKBOOK_BYTES, makeImportPayload, makeImportPreview, makeItineraryTemplate, parseItineraryWorkbook, validateWorkbookContainer,
  type ImportMode, type PreviewDay,
} from './itinerary-workbook'

type UpdatedTrip = Trip & { access: 'owner' }
type ImportError = 'downloadError' | 'serverError' | 'sessionError' | 'requestError' | ExcelWorkbookError

export function ExcelImportDialog({ tripId, days, revision, onImported }: {
  tripId: string
  days: readonly TripDay[]
  revision: number
  onImported: (updated: UpdatedTrip) => void
}) {
  const { language, locale } = useLanguage()
  const copy = excelImportCopy[language]
  const fileId = useId()
  const modeId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const readingVersion = useRef(0)
  const submitStarted = useRef(false)
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<ImportMode>('append')
  const [preview, setPreview] = useState<{ days: PreviewDay[]; revision: number }>()
  const activities = preview?.days ?? []
  const [confirmed, setConfirmed] = useState(false)
  const [reading, setReading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [reloadRequired, setReloadRequired] = useState(false)
  const [error, setError] = useState<ImportError>()
  const activityCount = activities.reduce((count, day) => count + day.activities.length, 0)
  const errorMessage = reloadRequired ? copy.conflictError : error instanceof ExcelWorkbookError
    ? (error.sheet ? copy.location(error.sheet, error.row) : '') + copy.errors[error.code]
    : error ? copy[error] : null

  function openChanged(next: boolean) {
    if (submitStarted.current) return
    if (!next) {
      readingVersion.current += 1
      setError(undefined)
      setConfirmed(false)
      setReading(false)
      setPreview(undefined)
      setMode('append')
    }
    setOpen(next)
  }

  async function downloadTemplate() {
    setError(undefined)
    try {
      const { default: writeWorkbook } = await import('write-excel-file/browser')
      await writeWorkbook(makeItineraryTemplate(language)).toFile(language === 'vi' ? 'TripPlan-mau-lich-trinh.xlsx' : 'TripPlan-itinerary-template.xlsx')
    } catch {
      setError('downloadError')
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
      if (!file.name.toLowerCase().endsWith('.xlsx') || file.size < 22 || file.size > MAX_WORKBOOK_BYTES) {
        throw new ExcelWorkbookError('file')
      }
      const bytes = new Uint8Array(await file.arrayBuffer())
      validateWorkbookContainer(bytes)
      const { default: readWorkbook } = await import('read-excel-file/browser')
      const preview = makeImportPreview(parseItineraryWorkbook(await readWorkbook(bytes), days), days)
      if (version === readingVersion.current) setPreview({ days: preview, revision })
    } catch (error) {
      if (version === readingVersion.current) {
        if (inputRef.current) inputRef.current.value = ''
        setError(error instanceof ExcelWorkbookError ? error : new ExcelWorkbookError('file'))
      }
    } finally {
      if (version === readingVersion.current) setReading(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitStarted.current || reloadRequired || !confirmed || !preview || !activities.length || reading) return
    submitStarted.current = true
    setSaving(true)
    setError(undefined)
    try {
      const response = await fetch('/api/trips/' + encodeURIComponent(tripId) + '/itinerary-import', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(makeImportPayload(mode, preview.days, preview.revision)),
      })
      if (!response.ok) {
        setConfirmed(false)
        if (response.status === 409) {
          setReloadRequired(true)
          return
        }
        setError([401, 403].includes(response.status) ? 'sessionError'
          : [404, 422].includes(response.status) ? 'requestError' : 'serverError')
        return
      }
      const updated = await response.json() as UpdatedTrip
      if (!updated || updated.id !== tripId || !Array.isArray(updated.days) || updated.access !== 'owner') {
        throw new Error('Unexpected itinerary import response')
      }
      onImported(updated)
      submitStarted.current = false
      openChanged(false)
    } catch {
      // The server may already have applied this request. Never leave a
      // previous confirmation armed for a second click.
      setConfirmed(false)
      setError('serverError')
    } finally {
      submitStarted.current = false
      setSaving(false)
    }
  }

  return <Dialog open={open} onOpenChange={openChanged}>
    <DialogTrigger asChild><Button type="button" variant="outline" className="min-h-11 border-border">
      <FileSpreadsheet aria-hidden="true" />{copy.trigger}
    </Button></DialogTrigger>
    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain bg-card" showCloseButton={!saving} closeLabel={copy.close}
      onEscapeKeyDown={event => { if (submitStarted.current) event.preventDefault() }}
      onPointerDownOutside={event => { if (submitStarted.current || reading || activities.length) event.preventDefault() }}>
      <DialogHeader>
        <DialogTitle>{copy.title}</DialogTitle>
        <DialogDescription>{copy.description}</DialogDescription>
      </DialogHeader>
      <form className="grid min-w-0 gap-4" onSubmit={submit}>
        <Button type="button" variant="outline" className="min-h-11 w-fit border-border" disabled={saving} onClick={downloadTemplate}>
          <Download aria-hidden="true" />{copy.download}
        </Button>
        <div className="grid min-w-0 gap-2">
          <Label htmlFor={fileId}>{copy.file}</Label>
          <Input ref={inputRef} id={fileId} type="file" name="workbook" disabled={saving || reloadRequired}
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            aria-describedby={fileId + '-hint'} className="min-h-11 min-w-0 pt-2" onChange={chooseFile} />
          <p id={fileId + '-hint'} className="text-sm leading-relaxed text-muted-foreground">{copy.fileHint}</p>
        </div>
        <fieldset disabled={saving || reloadRequired} className="grid gap-2">
          <legend className="text-sm font-semibold">{copy.mode}</legend>
          <div className="flex flex-wrap gap-4">
            {(['append', 'replace'] as const).map(option => <label key={option} className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm">
              <input name={modeId} type="radio" value={option} checked={mode === option}
                className="size-4 accent-primary" onChange={() => { setMode(option); setConfirmed(false) }} />
              {copy[option]}
            </label>)}
          </div>
          <p className="text-sm text-muted-foreground">{mode === 'replace' ? copy.replaceHint : copy.appendHint}</p>
        </fieldset>
        {reading && <p role="status" className="text-sm">{copy.loading}</p>}
        {saving && <p role="status" className="text-sm">{copy.saving}</p>}
        {errorMessage && <p role="alert" className="wrap-break-word text-sm text-destructive">{errorMessage}</p>}
        {activities.length > 0 && <>
          <section className="rounded-lg border border-border bg-muted p-3">
            <h3 aria-live="polite" className="text-sm font-semibold">{copy.preview(activityCount, activities.length)}</h3>
            <ul className="mt-2 max-h-44 space-y-1.5 overflow-y-auto text-sm text-muted-foreground" tabIndex={0}>
              {activities.map(day => <li key={day.date} className="flex flex-wrap justify-between gap-x-2">
                <time dateTime={day.date}>{formatDate(day.date, locale)}</time>
                <span>{copy.count(day.activities.length)}</span>
                {mode === 'replace' && <span className="w-full">{copy.removed(day.expectedActivityIds.length)}</span>}
              </li>)}
            </ul>
          </section>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-semibold">
            <input type="checkbox" className="size-4 accent-primary" checked={confirmed} disabled={saving || reloadRequired}
              onChange={event => setConfirmed(event.target.checked)} />{copy.confirm}
          </label>
        </>}
        <DialogFooter>
          <DialogClose asChild><Button type="button" variant="outline" disabled={saving}>{copy.cancel}</Button></DialogClose>
          {reloadRequired
            ? <Button type="button" onClick={() => window.location.reload()}>{copy.reloadTrip}</Button>
            : <Button type="submit" disabled={saving || reading || !confirmed || !activities.length}>{copy.submit}</Button>}
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}
