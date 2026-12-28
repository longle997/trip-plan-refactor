import { useRef, useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { cn } from '@/shared/lib/utils'
import { ApiError } from '@/shared/lib/api'
import type { Activity, ActivityDraft, Expense, ItineraryColumn, Member, TripDay } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import type { MessageKey } from '@/shared/lib/messages'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { NumberInput } from '@/shared/ui/number-input'
import { Label } from '@/shared/ui/label'
import { Textarea } from '@/shared/ui/textarea'
import { expensesForActivity, parseOptionalAmount, type ActivitySpendDraft } from './activity-spend'
import { validateActivity } from './activity-form'
import { formatNavigationDate } from './navigation-date'
import { PlacePicker } from './place-picker'

export interface ActivityEditor {
  dayId: string
  activity?: Activity
  deleteOnly?: boolean
  prefillTitle?: string
  prefillLocation?: string
  revision?: number
}

export function ActivityDialog({ editor, days, close, onSave, onDelete, columns, members = [], expenses = [], city = '' }: {
  editor: ActivityEditor
  days: TripDay[]
  columns: ItineraryColumn[]
  members?: Member[]
  expenses?: Expense[]
  city?: string
  close: () => void
  onSave: (draft: ActivityDraft, dayId: string, spend?: ActivitySpendDraft) => Promise<void>
  onDelete?: () => Promise<void>
}) {
  const { t, locale } = useLanguage()
  const [error, setError] = useState<MessageKey>()
  const [pending, setPending] = useState(false)
  const values = editor.activity
  const linked = expensesForActivity(expenses, values?.id)[0]
  const [participantMode, setParticipantMode] = useState<'all' | 'selected'>(linked?.splitMode === 'selected' ? 'selected' : 'all')
  const deleteOnly = Boolean(editor.deleteOnly && onDelete)
  const cancel = useRef<HTMLButtonElement>(null)
  const stale = error === 'staleActivity'
  const field = 'min-h-[41px] rounded-lg border-border-subtle bg-card shadow-none sm:min-h-10'
  const label = 'gap-0.5 text-xs font-semibold text-muted-foreground'
  const dayLabel = (day: TripDay, index: number) =>
    `${t('day')} ${index + 1}` + (day.date ? ` · ${formatNavigationDate(day.date, locale)}` : '')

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
    if (pending || stale) return
    if (deleteOnly) return void remove()
    const fields = new FormData(event.currentTarget)
    const part = fields.get('dayPart')
    const customValues = Object.fromEntries(columns.map(column =>
      [column.id, String(fields.get('column-' + column.id) ?? '').trim()]).filter(([, value]) => value))
    const latRaw = String(fields.get('lat') ?? '').trim()
    const lngRaw = String(fields.get('lng') ?? '').trim()
    const result = validateActivity({
      customValues,
      dayPart: part === 'morning' || part === 'afternoon' || part === 'evening' ? part : null,
      title: String(fields.get('title') ?? ''),
      time: String(fields.get('time') ?? ''),
      location: String(fields.get('location') ?? ''),
      notes: String(fields.get('notes') ?? ''),
      lat: latRaw ? Number(latRaw) : null,
      lng: lngRaw ? Number(lngRaw) : null,
      mapUrl: String(fields.get('mapUrl') ?? ''),
    })
    if ('error' in result) return setError(result.error)
    let spend: ActivitySpendDraft | undefined
    try {
      parseOptionalAmount(String(fields.get('amount') ?? ''))
      spend = {
        amountText: String(fields.get('amount') ?? ''),
        payerId: String(fields.get('payerId') ?? ''),
        participantMode,
        participantIds: fields.getAll('participantIds').map(String),
      }
    } catch {
      return setError('invalidRequest')
    }
    setError(undefined)
    setPending(true)
    try {
      await onSave(result.data, String(fields.get('dayId')), spend)
      close()
    } catch (error: unknown) {
      setError(error instanceof ApiError && error.status === 409 ? 'staleActivity'
        : error instanceof ApiError && error.status === 422 ? 'invalidRequest' : 'saveError')
      setPending(false)
    }
  }

  return <Dialog open onOpenChange={open => { if (!open && !pending) close() }}>
    <DialogContent
      className="max-h-[calc(100dvh-1rem)] gap-0 overflow-y-auto overscroll-contain rounded-2xl border-border-subtle bg-card p-6 shadow-none sm:max-w-[28.75rem] max-sm:top-auto max-sm:bottom-0 max-sm:max-w-full max-sm:translate-y-0 max-sm:rounded-b-none max-sm:px-4 max-sm:pt-5 max-sm:pb-[max(1rem,env(safe-area-inset-bottom))] [&>[data-slot=dialog-close]]:grid [&>[data-slot=dialog-close]]:size-11 [&>[data-slot=dialog-close]]:place-items-center [&>[data-slot=dialog-close]]:rounded-lg [&>[data-slot=dialog-close]]:border [&>[data-slot=dialog-close]]:border-border-subtle [&>[data-slot=dialog-close]]:bg-card sm:[&>[data-slot=dialog-close]]:size-8"
      overlayClassName="bg-foreground/35"
      showCloseButton={!pending} closeLabel={t("close")}
      onOpenAutoFocus={event => {
        if (!(event.target instanceof HTMLElement)) return
        event.preventDefault()
        const target = deleteOnly ? cancel.current ?? event.target : event.target
        target.focus({ preventScroll: true })
      }}
      onEscapeKeyDown={event => { if (pending) event.preventDefault() }}
      onPointerDownOutside={event => { if (pending) event.preventDefault() }}>
      <DialogHeader className="mb-7 pr-12 text-left sm:mb-5">
        <DialogTitle className={cn('text-2xl leading-tight font-normal', values && 'font-serif')}>
          {t(deleteOnly ? 'deleteActivity' : values ? 'editActivity' : 'addActivity')}
        </DialogTitle>
        <DialogDescription className="sr-only">{t(deleteOnly ? 'deleteActivityWarning' : 'activityDayHint')}</DialogDescription>
      </DialogHeader>
      <form className="grid gap-3.5" onSubmit={submit}>
        {deleteOnly ? <p className="font-medium wrap-anywhere">{values?.title}</p> : <>
          <div className="grid gap-1.5">
            <Label htmlFor="activity-date" className={label}>{t('day')}<span aria-hidden="true" className="text-destructive">*</span></Label>
            <select id="activity-date" name="dayId" defaultValue={editor.dayId} disabled={pending}
              className={cn('w-full border px-3 text-base focus-visible:ring-2 focus-visible:ring-ring sm:text-sm', field)}>
              {days.map((day, index) => <option key={day.id} value={day.id}>{dayLabel(day, index)}</option>)}
              {/* A trip without days gets an undated first day when this activity is saved. */}
              {!days.length && <option value="">{t('day')} 1</option>}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="activity-day-part" className={label}>{t('activityFormPart')}</Label>
            <select id="activity-day-part" name="dayPart" defaultValue={values?.dayPart ?? ''} disabled={pending}
              className={cn('w-full border px-3 text-base focus-visible:ring-2 focus-visible:ring-ring sm:text-sm', field)}>
              <option value="">{t('automaticDayPart')}</option>
              <option value="morning">{t('morningOption')}</option>
              <option value="afternoon">{t('afternoonOption')}</option>
              <option value="evening">{t('eveningOption')}</option>
            </select>
          </div>
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor="activity-time" className={label}>{t('activityFormStart')} <span aria-hidden="true" className="font-normal">· {t('optionalField')}</span></Label>
            <Input id="activity-time" className={field} name="time" type="time" defaultValue={values?.time} disabled={pending} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="activity-location" className={label}>{t('location')}</Label>
            <PlacePicker defaultValue={values?.location || editor.prefillLocation || ''} defaultMap={values?.mapUrl}
              defaultLat={values?.lat} defaultLng={values?.lng} city={city} disabled={pending} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="activity-title" className={label}>{t('activityFormName')}<span aria-hidden="true" className="text-destructive">*</span></Label>
            <Input id="activity-title" className={field} name="title" required maxLength={160} defaultValue={values?.title ?? editor.prefillTitle} disabled={pending} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="activity-notes" className={label}>{t('notes')} <span aria-hidden="true" className="font-normal">· {t('optionalField')}</span></Label>
            <Textarea id="activity-notes" className={cn(field, 'min-h-20 sm:min-h-[71px]')} name="notes" maxLength={2000} defaultValue={values?.notes} disabled={pending} />
          </div>
          {members.length > 0 && <>
            <div className="grid min-w-0 gap-1.5">
              <Label htmlFor="activity-amount" className={label}>{t('amountVnd')} <span aria-hidden="true" className="font-normal">· {t('optionalField')}</span></Label>
              <NumberInput id="activity-amount" className={field} name="amount" defaultValue={linked?.amount ?? ''} disabled={pending} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="activity-payer" className={label}>{t('payer')} <span aria-hidden="true" className="font-normal">· {t('optionalField')}</span></Label>
              <select id="activity-payer" name="payerId" defaultValue={linked?.payerId ?? ''} disabled={pending}
                className={cn('w-full border px-3 text-base focus-visible:ring-2 focus-visible:ring-ring sm:text-sm', field)}>
                <option value="">{t('choosePayer')}</option>
                {members.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}
              </select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="activity-participants" className={label}>{t('participants')}</Label>
              <select id="activity-participants" disabled={pending} value={participantMode}
                onChange={event => setParticipantMode(event.target.value === 'selected' ? 'selected' : 'all')}
                className={cn('w-full border px-3 text-base focus-visible:ring-2 focus-visible:ring-ring sm:text-sm', field)}>
                <option value="all">{t('allMembers')}</option>
                <option value="selected">{t('selectedMembers')}</option>
              </select>
            </div>
            {participantMode === 'selected' && <fieldset className="grid gap-1.5 rounded-lg border border-border-subtle px-3 py-2">
              <legend className="px-1 text-xs font-semibold">{t('chooseAtLeastOne')}</legend>
              {members.map(member => <label key={member.id} className="flex min-h-11 items-center gap-2 text-sm">
                <input type="checkbox" name="participantIds" value={member.id} defaultChecked={linked?.participantIds.includes(member.id)} disabled={pending} />
                {member.name}
              </label>)}
            </fieldset>}
          </>}
          {columns.map(column => {
            const id = 'column-' + column.id
            const value = values?.customValues?.[column.id] ?? ''
            return <div key={column.id} className="grid min-w-0 gap-1.5">
              <Label htmlFor={id} className={label}>{column.label}</Label>
              {column.kind === 'select' ?
                <select id={id} name={id} defaultValue={value} disabled={pending}
                  className={cn("w-full border px-3 text-sm", field)}>
                  <option value="">—</option>
                  {column.options.map(option => <option key={option} value={option}>{option}</option>)}
                </select>
                : column.kind === 'location' ?
                  <PlacePicker name={id} defaultValue={value} city={city} persistPin={false} disabled={pending} />
                : <Input id={id} className={field} name={id} type={column.kind === 'time' ? 'time' : 'text'} maxLength={200}
                  defaultValue={value} disabled={pending} />}
            </div>
          })}
        </>}
        {error && <p role="alert" className="text-sm text-destructive">{t(error)}</p>}
        {deleteOnly && <p role="status" className="text-sm text-destructive">{t('deleteActivityWarning')}</p>}
        <DialogFooter className="mt-3 flex-row flex-wrap justify-end [&>button]:min-h-11 sm:[&>button]:min-h-9">
          {deleteOnly && <Button type="button" variant="destructive" disabled={pending || stale}
            onClick={() => void remove()}>{t('confirmDelete')}</Button>}
          <DialogClose asChild><Button ref={cancel} type="button" variant="outline" className="border-border-subtle bg-card" disabled={pending}>{t('cancel')}</Button></DialogClose>
          {!deleteOnly && <Button type="submit" disabled={pending || stale}>{!values && <Plus aria-hidden="true" />}{t(pending ? 'saving' : values ? 'saveActivity' : 'addActivity')}</Button>}
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}
