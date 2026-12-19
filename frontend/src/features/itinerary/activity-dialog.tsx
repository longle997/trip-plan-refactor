import { useState, type FormEvent } from 'react'
import { ApiError } from '@/shared/lib/api'
import type { Activity, ActivityDraft } from '@/shared/lib/contracts'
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
  date: string
  activity?: Activity
  revision?: number
}

export function ActivityDialog({ editor, close, onSave }: {
  editor: ActivityEditor
  close: () => void
  onSave: (draft: ActivityDraft) => Promise<void>
}) {
  const { t, locale } = useLanguage()
  const [error, setError] = useState<MessageKey>()
  const [pending, setPending] = useState(false)
  const values = editor.activity

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || error === "staleActivity") return
    const fields = new FormData(event.currentTarget)
    const result = validateActivity({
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
        <DialogDescription>{t('dateToSchedule')}: {formatDate(editor.date, locale)}</DialogDescription>
      </DialogHeader>
      <form className="grid gap-4" onSubmit={submit}>
        <div className="grid gap-2">
          <Label htmlFor="activity-title">{t('activityTitle')}</Label>
          <Input id="activity-title" name="title" required maxLength={160} defaultValue={values?.title} disabled={pending} />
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
        {error && <p role="alert" className="text-sm text-destructive">{t(error)}</p>}
        <DialogFooter>
          <DialogClose asChild><Button type="button" variant="outline" disabled={pending}>{t('cancel')}</Button></DialogClose>
          <Button type="submit" disabled={pending || error === "staleActivity"}>{t(pending ? 'saving' : 'saveActivity')}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}
