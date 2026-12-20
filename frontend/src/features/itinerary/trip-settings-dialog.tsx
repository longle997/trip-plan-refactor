import { useState, type FormEvent } from 'react'
import { ApiError } from '@/shared/lib/api'
import type { ItineraryMode, TripPreferences } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import type { MessageKey } from '@/shared/lib/messages'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'

export function TripSettingsDialog({ initial, close, save }: {
  initial: TripPreferences
  close: () => void
  save: (value: TripPreferences) => Promise<void>
}) {
  const { t } = useLanguage()
  const [title, setTitle] = useState(initial.title)
  const [mode, setMode] = useState(initial.itineraryMode)
  const [pending, setPending] = useState(false)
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

  return <Dialog open onOpenChange={open => { if (!open && !pending) close() }}>
    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto bg-card" showCloseButton={!pending}
      closeLabel={t('close')}
      onEscapeKeyDown={event => { if (pending) event.preventDefault() }}
      onPointerDownOutside={event => { if (pending) event.preventDefault() }}>
      <DialogHeader>
        <DialogTitle>{t('tripSettings')}</DialogTitle>
        <DialogDescription>{t('tripSettingsHint')}</DialogDescription>
      </DialogHeader>
      <form className="grid gap-4" onSubmit={submit}>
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
        <DialogFooter>
          <DialogClose asChild><Button type="button" variant="outline" disabled={pending}>{t('cancel')}</Button></DialogClose>
          <Button type="submit" disabled={pending || error === 'staleActivity'}>{t(pending ? 'saving' : 'saveSettings')}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}
