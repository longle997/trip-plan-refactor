import { useRef, useState, type FormEvent } from 'react'
import { Trash2 } from 'lucide-react'
import { ApiError } from '@/shared/lib/api'
import type { ItineraryMode, TripPreferences } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import type { MessageKey } from '@/shared/lib/messages'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'

export function TripSettingsDialog({ initial, close, save, remove }: {
  initial: TripPreferences
  close: () => void
  save: (value: TripPreferences) => Promise<void>
  remove?: () => Promise<void>
}) {
  const { t } = useLanguage()
  const [title, setTitle] = useState(initial.title)
  const [mode, setMode] = useState(initial.itineraryMode)
  const [pending, setPending] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const removeTrigger = useRef<HTMLButtonElement>(null)
  const cancelConfirmation = useRef<HTMLButtonElement>(null)
  const deleting = useRef(false)
  const [error, setError] = useState<MessageKey>()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || error === 'staleActivity') return
    if (!title.trim()) return setError('titleRequired')
    setPending(true)
    setError(undefined)
    try {
      await save({ title: title.trim(), itineraryMode: mode, expectedRevision: initial.expectedRevision })
      close()
    } catch (error) {
      setError(error instanceof ApiError && error.status === 409 ? 'staleActivity'
        : error instanceof ApiError && error.status === 422 ? 'invalidRequest' : 'saveError')
      setPending(false)
    }
  }

  async function confirmDelete() {
    if (!remove || !confirming || deleting.current || pending || error === 'staleActivity') return
    deleting.current = true
    setPending(true)
    setError(undefined)
    try {
      await remove()
    } catch (cause) {
      setError(cause instanceof ApiError && cause.status === 409 ? 'staleActivity' : 'deleteTripError')
      setPending(false)
      deleting.current = false
    }
  }

  return <Dialog open onOpenChange={open => { if (!open && !pending) close() }}>
    <DialogContent mobileSheet overlayClassName="bg-foreground/35 backdrop-blur-[2px]"
      className="max-h-[94dvh] overflow-y-auto bg-card sm:max-w-[460px]" showCloseButton={!pending}
      closeLabel={t('close')}
      onEscapeKeyDown={event => { if (pending) event.preventDefault() }}
      onPointerDownOutside={event => { if (pending) event.preventDefault() }}>
      <DialogHeader className="pr-11 text-left">
        <DialogTitle className="font-serif text-2xl font-normal">{t(confirming ? 'deleteTrip' : 'tripSettings')}</DialogTitle>
        <DialogDescription>{confirming ? t('deleteTripWarning').replace('{trip}', () => initial.title) : t('tripSettingsHint')}</DialogDescription>
      </DialogHeader>
      {confirming ? <>
        {error && <p role="alert" className="text-sm text-destructive">{t(error)}</p>}
        <DialogFooter className="flex-row justify-end">
          <Button ref={cancelConfirmation} type="button" variant="outline" className="min-h-11" disabled={pending} onClick={() => {
            setConfirming(false)
            requestAnimationFrame(() => removeTrigger.current?.focus())
          }}>{t('cancel')}</Button>
          <Button type="button" variant="destructive" className="min-h-11"
            disabled={pending || error === 'staleActivity'} onClick={() => void confirmDelete()}>
            <Trash2 aria-hidden="true" />{t(pending ? 'saving' : 'deleteTrip')}
          </Button>
        </DialogFooter>
      </> : <form className="grid gap-4" onSubmit={submit}>
        <div className="grid gap-2">
          <Label htmlFor="itinerary-trip-name">{t('tripName')}</Label>
          <Input id="itinerary-trip-name" required maxLength={120} value={title} disabled={pending}
            onChange={event => setTitle(event.target.value)} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="itinerary-default-mode">{t('defaultItineraryMode')}</Label>
          <select id="itinerary-default-mode" value={mode} disabled={pending}
            onChange={event => setMode(event.target.value as ItineraryMode)}
            className="h-11 rounded-md border border-input bg-background px-3 text-sm focus-visible:ring-2 focus-visible:ring-ring">
            <option value="grouped">{t('grouped')}</option>
            <option value="chronological">{t('chronological')}</option>
          </select>
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{t(error)}</p>}
        <DialogFooter className="flex-row flex-wrap justify-end">
          {remove && <Button ref={removeTrigger} type="button" variant="outline" className="min-h-11 text-destructive sm:mr-auto"
            disabled={pending || error === 'staleActivity'} onClick={() => {
              setConfirming(true)
              setError(undefined)
              requestAnimationFrame(() => cancelConfirmation.current?.focus())
            }}><Trash2 aria-hidden="true" />{t('deleteTrip')}</Button>}
          <DialogClose asChild><Button type="button" variant="outline" disabled={pending}>{t('cancel')}</Button></DialogClose>
          <Button type="submit" disabled={pending || error === 'staleActivity'}>{t(pending ? 'saving' : 'saveSettings')}</Button>
        </DialogFooter>
      </form>}
    </DialogContent>
  </Dialog>
}
