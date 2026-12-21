import { useState, type FormEvent } from 'react'
import { Plus } from 'lucide-react'
import { ApiError, tripApi } from '@/shared/lib/api'
import { cn } from '@/shared/lib/utils'
import { useLanguage } from '@/shared/lib/i18n'
import type { MessageKey } from '@/shared/lib/messages'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { validateTrip } from './trip-form'

export function CreateTripDialog({ triggerClassName }: { triggerClassName?: string }) {
  const { t } = useLanguage()
  const [error, setError] = useState<MessageKey>()
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const fields = new FormData(event.currentTarget)
    const result = validateTrip({
      title: String(fields.get('title') ?? ''),
      startDate: String(fields.get('startDate') ?? ''),
      endDate: String(fields.get('endDate') ?? ''),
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

  return <Dialog onOpenChange={() => { if (!pending) setError(undefined) }}>
    <DialogTrigger asChild>
      <Button className={cn("min-h-11 w-full font-semibold sm:w-auto", triggerClassName)}><Plus /> {t('createTrip')}</Button>
    </DialogTrigger>
    <DialogContent mobileSheet overlayClassName="bg-foreground/35 backdrop-blur-[2px]" className="max-h-[calc(100dvh-2rem)] overflow-y-auto bg-card max-sm:max-h-[94dvh]" aria-describedby="create-trip-description" showCloseButton={!pending} closeLabel={t("close")}
      onEscapeKeyDown={event => { if (pending) event.preventDefault() }}
      onPointerDownOutside={event => { if (pending) event.preventDefault() }}>
      <DialogHeader className="pr-11 text-left">
        <DialogTitle className="text-2xl font-normal">{t('createTrip')}</DialogTitle>
        <DialogDescription id="create-trip-description">{t('createDescription')}</DialogDescription>
      </DialogHeader>
      <form className="grid gap-4" onSubmit={submit}>
        <div className="grid gap-2">
          <Label htmlFor="trip-title">{t('tripName')}</Label>
          <Input id="trip-title" name="title" required maxLength={120} autoFocus disabled={pending} />
        </div>
        <div className="grid min-w-0 gap-4 sm:grid-cols-2">
          <div className="grid min-w-0 gap-2">
            <Label htmlFor="trip-start">{t('startDate')}</Label>
            <Input id="trip-start" name="startDate" type="date" required disabled={pending} />
          </div>
          <div className="grid min-w-0 gap-2">
            <Label htmlFor="trip-end">{t('endDate')}</Label>
            <Input id="trip-end" name="endDate" type="date" required disabled={pending} />
          </div>
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{t(error)}</p>}
        <DialogFooter className="flex-row justify-end">
          <DialogClose asChild><Button variant="outline" className="min-h-11" type="button" disabled={pending}>{t('cancel')}</Button></DialogClose>
          <Button type="submit" className="min-h-11" disabled={pending}>{t(pending ? 'saving' : 'createTrip')}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}
