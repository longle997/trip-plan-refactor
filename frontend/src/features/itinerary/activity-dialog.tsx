import { useState, type FormEvent } from 'react'
import { ApiError } from '@/shared/lib/api'
import type { Activity, ActivityDraft, ItineraryColumn } from '@/shared/lib/contracts'
import { formatDate } from '@/shared/lib/dates'
import { useLanguage } from '@/shared/lib/i18n'
import type { MessageKey } from '@/shared/lib/messages'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { Textarea } from '@/shared/ui/textarea'
import { validateActivity } from './activity-form'

export interface ActivityEditor {
  dayId: string
  date: string | null
  activity?: Activity
  prefillTitle?: string
  revision?: number
}

export function ActivityDialog({ editor, close, onSave, onDelete, columns }: {
  editor: ActivityEditor
  columns: ItineraryColumn[]
  close: () => void
  onSave: (draft: ActivityDraft) => Promise<void>
  onDelete?: () => Promise<void>
}) {
  const { t, locale } = useLanguage()
  const [error, setError] = useState<MessageKey>()
  const [pending, setPending] = useState(false)
  const values = editor.activity
  const [confirming, setConfirming] = useState(false)
  const stale = error === 'staleActivity'

  async function remove() {
    if (!onDelete || pending || stale) return
    setPending(true)
    setError(undefined)
    try {
      await onDelete()
      close()
    } catch (error) {
      setError(error instanceof ApiError && error.status === 409 ? 'staleActivity' : 'saveError')
      setPending(false)
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || stale || confirming) return
    const fields = new FormData(event.currentTarget)
    const part = fields.get('dayPart')
    const customValues = Object.fromEntries(columns.map(column =>
      [column.id, String(fields.get('column-' + column.id) ?? '').trim()]).filter(([, value]) => value))
    const result = validateActivity({
      customValues,
      dayPart: part === 'morning' || part === 'afternoon' || part === 'evening' ? part : null,
      title: String(fields.get('title') ?? ''),
      time: String(fields.get('time') ?? ''),
      location: String(fields.get('location') ?? ''),
      notes: String(fields.get('notes') ?? ''),
    })
    if ('error' in result) return setError(result.error)
    setError(undefined)
    setPending(true)
    try {
      await onSave(result.data)
      close()
    } catch (error: unknown) {
      setError(error instanceof ApiError && error.status === 409 ? 'staleActivity'
        : error instanceof ApiError && error.status === 422 ? 'invalidRequest' : 'saveError')
      setPending(false)
    }
  }

  return <Dialog open onOpenChange={open => { if (!open && !pending) close() }}>
    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto bg-card" showCloseButton={!pending} closeLabel={t("close")}
      onEscapeKeyDown={event => { if (pending) event.preventDefault() }}
      onPointerDownOutside={event => { if (pending) event.preventDefault() }}>
      <DialogHeader>
        <DialogTitle>{t(values ? 'editActivity' : 'addActivity')}</DialogTitle>
        <DialogDescription>{t('dateToSchedule')}: {editor.date ? formatDate(editor.date, locale) : t('noDate')}</DialogDescription>
      </DialogHeader>
      <form className="grid gap-4" onSubmit={submit}>
        <div className="grid gap-2">
          <Label htmlFor="activity-title">{t('activityTitle')}</Label>
          <Input id="activity-title" name="title" required maxLength={160} defaultValue={values?.title ?? editor.prefillTitle} disabled={pending} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="activity-day-part">{t('activityDayPart')}</Label>
          <select id="activity-day-part" name="dayPart" defaultValue={values?.dayPart ?? ''} disabled={pending}
            className="h-11 rounded-md border border-input bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring">
            <option value="">{t('automaticDayPart')}</option>
            <option value="morning">{t('morning')}</option>
            <option value="afternoon">{t('afternoon')}</option>
            <option value="evening">{t('evening')}</option>
          </select>
        </div>
        <div className="grid min-w-0 gap-2">
          <Label htmlFor="activity-time">{t('time')}</Label>
          <Input id="activity-time" name="time" type="time" defaultValue={values?.time} disabled={pending} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="activity-location">{t('location')}</Label>
          <Input id="activity-location" name="location" maxLength={200} defaultValue={values?.location} disabled={pending} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="activity-notes">{t('notes')}</Label>
          <Textarea id="activity-notes" name="notes" maxLength={2000} defaultValue={values?.notes} disabled={pending} />
        </div>
        {columns.map(column => {
          const id = 'column-' + column.id
          const value = values?.customValues?.[column.id] ?? ''
          return <div key={column.id} className="grid min-w-0 gap-2">
            <Label htmlFor={id}>{column.label}</Label>
            {column.kind === 'select' ?
              <select id={id} name={id} defaultValue={value} disabled={pending}
                className="h-11 rounded-md border border-input bg-background px-3 text-sm">
                <option value="">—</option>
                {column.options.map(option => <option key={option} value={option}>{option}</option>)}
              </select>
              : <Input id={id} name={id} type={column.kind === 'time' ? 'time' : 'text'} maxLength={200}
                defaultValue={value} disabled={pending} />}
          </div>
        })}
        {error && <p role="alert" className="text-sm text-destructive">{t(error)}</p>}
        {confirming && <p role="status" className="text-sm text-destructive">{t('deleteActivityWarning')}</p>}
        <DialogFooter>
          {onDelete && <Button type="button" variant={confirming ? 'destructive' : 'outline'} disabled={pending || stale}
            onClick={() => confirming ? void remove() : setConfirming(true)}>{t(confirming ? 'confirmDelete' : 'deleteActivity')}</Button>}
          <DialogClose asChild><Button type="button" variant="outline" disabled={pending}>{t('cancel')}</Button></DialogClose>
          <Button type="submit" disabled={pending || stale || confirming}>{t(pending ? 'saving' : 'saveActivity')}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}
