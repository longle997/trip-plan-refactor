import { useState, type FormEvent } from 'react'
import { ApiError } from '@/shared/lib/api'
import type { TripDay } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import type { MessageKey } from '@/shared/lib/messages'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'

export type DayEditor = { day?: TripDay; revision: number }

export function DaySettingsDialog({ editor, canDelete, close, save, remove }: {
  editor: DayEditor
  canDelete: boolean
  close: () => void
  save: (date: string | null) => Promise<void>
  remove: () => Promise<void>
}) {
  const { t } = useLanguage()
  const [date, setDate] = useState(editor.day?.date ?? '')
  const [pending, setPending] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<MessageKey>()
  const stale = error === 'staleActivity'

  async function perform(action: () => Promise<void>) {
    if (pending || stale) return
    setPending(true)
    setError(undefined)
    try {
      await action()
      close()
    } catch (error) {
      setError(error instanceof ApiError && error.status === 409 ? 'staleActivity'
        : error instanceof ApiError && error.status === 422 ? 'invalidDay' : 'saveError')
      setPending(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!confirming) void perform(() => save(date || null))
  }

  return <Dialog open onOpenChange={open => { if (!open && !pending) close() }}>
    <DialogContent mobileSheet overlayClassName="bg-foreground/35 backdrop-blur-[2px]"
      className="max-h-[94dvh] overflow-y-auto overscroll-contain bg-card sm:max-w-[460px]" showCloseButton={!pending}
      closeLabel={t('close')}
      onEscapeKeyDown={event => { if (pending) event.preventDefault() }}
      onPointerDownOutside={event => { if (pending) event.preventDefault() }}>
      <DialogHeader className="pr-11 text-left">
        <DialogTitle className="font-serif text-2xl font-normal">{t(editor.day ? 'daySettings' : 'addDay')}</DialogTitle>
        <DialogDescription>{t('dayDateHint')}</DialogDescription>
      </DialogHeader>
      <form className="grid gap-4" onSubmit={submit}>
        <div className="grid gap-2">
          <Label htmlFor="itinerary-day-date">{t('dayDate')}</Label>
          <div className="flex flex-wrap gap-2">
            <Input id="itinerary-day-date" className="min-w-0 flex-1" type="date" min="0001-01-01" max="9999-12-31"
              value={date} onChange={event => setDate(event.target.value)} disabled={pending || confirming || stale} />
            {date && <Button type="button" variant="outline" disabled={pending || confirming || stale}
              onClick={() => setDate('')}>{t('clearDate')}</Button>}
          </div>
        </div>
        {error && <p role="alert" className="text-sm text-destructive">{t(error)}</p>}
        {confirming && <p role="status" className="text-sm text-destructive">{t('deleteDayWarning')}</p>}
        <DialogFooter className="flex-row flex-wrap justify-end [&>button]:min-h-11">
          {canDelete && <Button type="button" variant={confirming ? 'destructive' : 'outline'}
            disabled={pending || stale}
            onClick={() => confirming ? void perform(remove) : setConfirming(true)}>
            {t(confirming ? 'confirmDelete' : 'deleteDay')}
          </Button>}
          <DialogClose asChild><Button type="button" variant="outline" disabled={pending}>{t('cancel')}</Button></DialogClose>
          {!confirming && <Button type="submit" disabled={pending || stale}>{t(pending ? 'saving' : 'saveDay')}</Button>}
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}
