import { useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { ApiError, tripApi } from '@/shared/lib/api'
import type { ItineraryMode } from '@/shared/lib/contracts'
import { cn } from '@/shared/lib/utils'
import { useLanguage } from '@/shared/lib/i18n'
import type { MessageKey } from '@/shared/lib/messages'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { validateTrip } from './trip-form'

const choices = [
  { mode: 'grouped', label: 'createGrouped', hint: 'createGroupedHint' },
  { mode: 'chronological', label: 'chronological', hint: 'createChronologicalHint' },
] as const

export function CreateTripDialog({ triggerClassName }: { triggerClassName?: string }) {
  const { t } = useLanguage()
  const [error, setError] = useState<MessageKey>()
  const [pending, setPending] = useState(false)
  const [mode, setMode] = useState<ItineraryMode>('grouped')
  const [startDate, setStartDate] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const fields = new FormData(event.currentTarget)
    const result = validateTrip({
      title: String(fields.get('title') ?? ''),
      startDate: String(fields.get('startDate') ?? ''),
      endDate: String(fields.get('endDate') ?? ''),
      itineraryMode: mode,
    })
    if ('error' in result) return setError(result.error)
    setError(undefined)
    setPending(true)
    try {
      const trip = await tripApi.create(result.data)
      window.location.assign('/trips/' + encodeURIComponent(trip.id))
    } catch (error: unknown) {
      setError(error instanceof ApiError && error.status === 422 ? 'invalidRequest' : 'saveError')
      setPending(false)
    }
  }

  return <Dialog onOpenChange={open => {
    if (!open && !pending) {
      setError(undefined)
      setMode('grouped')
      setStartDate('')
    }
  }}>
    <DialogTrigger asChild>
      <Button className={cn("min-h-11 w-full font-semibold sm:w-auto", triggerClassName)}><Plus /> {t('createTrip')}</Button>
    </DialogTrigger>
    <DialogContent mobileSheet overlayClassName="bg-foreground/35 max-sm:backdrop-blur-[2px]"
      className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-xl border-input bg-card max-sm:max-h-[94dvh] sm:max-w-[460px] sm:[&>[data-slot=dialog-close]]:top-6 sm:[&>[data-slot=dialog-close]]:right-6 sm:[&>[data-slot=dialog-close]]:size-8" aria-describedby="create-trip-description" showCloseButton={!pending} closeLabel={t("close")}
      onEscapeKeyDown={event => { if (pending) event.preventDefault() }}
      onPointerDownOutside={event => { if (pending) event.preventDefault() }}>
      <DialogHeader className="pr-11 text-left">
        <DialogTitle className="text-2xl font-normal">{t('createTrip')}</DialogTitle>
        <DialogDescription id="create-trip-description" className="sr-only">{t('createDescription')}</DialogDescription>
      </DialogHeader>
      <form className="grid gap-3.5" onSubmit={submit}>
        <div className="grid gap-1.5">
          <Label className="text-xs font-semibold text-muted-foreground" htmlFor="trip-title">{t('tripName')}</Label>
          <Input id="trip-title" name="title" required maxLength={120} placeholder={t('createExample')} className="min-h-10" disabled={pending} />
        </div>
        <fieldset className="grid min-w-0 grid-cols-2 gap-2" disabled={pending}>
          <legend className="mb-1.5 text-xs font-semibold text-muted-foreground">{t('createLayout')}</legend>
          {choices.map(choice => <label key={choice.mode}
            className="flex min-h-[3.75rem] min-w-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border border-input px-2 py-1 text-center has-checked:border-primary has-checked:bg-secondary has-focus-visible:outline-2 has-focus-visible:outline-ring">
            <input type="radio" name="itineraryMode" className="sr-only" value={choice.mode} checked={mode === choice.mode}
              onChange={() => setMode(choice.mode)} />
            <strong className="text-xs font-semibold text-foreground">{t(choice.label)}</strong>
            <span className="text-[11px] leading-tight text-muted-foreground">{t(choice.hint)}</span>
          </label>)}
        </fieldset>
        <div className="grid gap-1.5">
          <Label className="text-xs font-semibold text-muted-foreground" htmlFor="trip-start">{t('startDate')} <span aria-hidden="true">{t('createOptional')}</span></Label>
          <Input id="trip-start" name="startDate" aria-label={t('startDate')} type="date" max="9999-12-31" className="min-h-10"
            value={startDate} onChange={event => setStartDate(event.target.value)} disabled={pending} />
        </div>
        {startDate && <div className="grid gap-1.5">
          <Label className="text-xs font-semibold text-muted-foreground" htmlFor="trip-end">{t('endDate')} <span aria-hidden="true">{t('createOptional')}</span></Label>
          <Input id="trip-end" name="endDate" aria-label={t('endDate')} type="date" min={startDate} max="9999-12-31" className="min-h-10" disabled={pending} />
        </div>}
        {error && <p role="alert" className="text-sm text-destructive">{t(error)}</p>}
        <DialogFooter className="mt-4 flex-row flex-wrap justify-end">
          <DialogClose asChild><Button variant="outline" className="min-h-11 border-input bg-card sm:min-h-9" type="button" disabled={pending}>{t('cancel')}</Button></DialogClose>
          <Button type="submit" className="min-h-11 sm:min-h-9" disabled={pending}>{!pending && <Plus aria-hidden="true" />}{t(pending ? 'saving' : 'createTrip')}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}
