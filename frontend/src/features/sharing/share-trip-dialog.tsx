import { useRef, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { tripApi } from '@/shared/lib/api'
import { useLanguage } from '@/shared/lib/i18n'
import type { MessageKey } from '@/shared/lib/messages'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/shared/ui/dialog'
import { Input } from '@/shared/ui/input'
import { Label } from '@/shared/ui/label'
import { EditorAccess } from './editor-access'
import { readOnlyLink } from './share-link'

export function ShareTripDialog({ tripId }: { tripId: string }) {
  const { t } = useLanguage()
  const [showEditors, setShowEditors] = useState(false)
  const [confirmChange, setConfirmChange] = useState(false)
  const [link, setLink] = useState('')
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState<MessageKey>()
  const [error, setError] = useState<MessageKey>()
  const input = useRef<HTMLInputElement>(null)
  const createTrigger = useRef<HTMLButtonElement>(null)
  const cancelConfirmation = useRef<HTMLButtonElement>(null)
  const busy = useRef(false)
  const attempt = useRef(0)

  async function createLink() {
    if (busy.current) return
    busy.current = true
    attempt.current += 1
    // The server might rotate the key before a response reaches us.
    setConfirmChange(false)
    setLink('')
    setPending(true)
    setNotice(undefined)
    setError(undefined)
    try {
      const { key } = await tripApi.createShareLink(tripId)
      setLink(readOnlyLink(window.location.origin, tripId, key))
    } catch {
      setError('shareOutcomeUnknown')
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  async function copyLink() {
    if (busy.current || !link) return
    const copiedAt = attempt.current
    setNotice(undefined)
    try {
      await navigator.clipboard.writeText(link)
      if (attempt.current === copiedAt) setNotice('linkCopied')
    } catch {
      if (attempt.current !== copiedAt) return
      input.current?.focus()
      input.current?.select()
      setNotice('copyUnavailable')
    }
  }

  return <Dialog onOpenChange={() => { setNotice(undefined); setConfirmChange(false); setShowEditors(false) }}>
    <DialogTrigger asChild>
      <Button size="sm" aria-label={t('shareTrip')} className="min-h-10 px-2.5 sm:px-3">
        <ArrowUpRight aria-hidden="true" className="hidden lg:block" />
        <span aria-hidden="true" className="lg:hidden">{t('shareShort')}</span>
        <span aria-hidden="true" className="hidden lg:inline">{t('shareTrip')}</span>
      </Button>
    </DialogTrigger>
    <DialogContent mobileSheet closeLabel={t('close')} overlayClassName="bg-foreground/35 backdrop-blur-[2px]"
      className="max-h-[94dvh] overflow-y-auto bg-card sm:max-w-[460px]">
      <DialogHeader className="pr-11 text-left">
        <DialogTitle className="font-serif text-2xl font-normal">{t('shareReadOnlyLink')}</DialogTitle>
        <DialogDescription>{t('shareDescription')}</DialogDescription>
      </DialogHeader>
      {link && <div className="grid min-w-0 gap-2">
        <Label htmlFor="read-only-link">{t('shareReadOnlyLink')}</Label>
        <Input id="read-only-link" ref={input} value={link} readOnly spellCheck={false} dir="ltr" />
      </div>}
      <p className="text-sm text-muted-foreground">{t('rotateNote')}</p>
      {notice && <p role="status" className="text-sm">{t(notice)}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{t(error)}</p>}
      <div className="flex flex-wrap gap-2">
        {link && <Button type="button" variant="outline" className="min-h-11" disabled={pending}
          onClick={() => void copyLink()}>{t('copyLink')}</Button>}
        <Button ref={createTrigger} type="button" variant="outline" className="min-h-11" disabled={pending}
          aria-expanded={confirmChange} onClick={() => {
            setConfirmChange(true)
            requestAnimationFrame(() => cancelConfirmation.current?.focus())
          }}>
          {t(pending ? 'creatingLink' : link ? 'rotateShareLink' : 'createShareLink')}
        </Button>
        <Button type="button" variant="outline" className="min-h-11" aria-expanded={showEditors}
          onClick={() => setShowEditors(value => !value)}>{t('editorsManage')}</Button>
      </div>
      {confirmChange && <div className="grid gap-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
        <p>{t('shareConfirmWarning')}</p>
        <DialogFooter className="flex-row flex-wrap justify-end">
          <Button ref={cancelConfirmation} type="button" variant="outline" className="min-h-11" onClick={() => {
            setConfirmChange(false)
            createTrigger.current?.focus()
          }}>{t('cancel')}</Button>
          <Button type="button" className="min-h-11" onClick={() => void createLink()}>
            {t(link ? 'shareConfirmRotate' : 'shareConfirmCreate')}
          </Button>
        </DialogFooter>
      </div>}
      {showEditors && <EditorAccess tripId={tripId} />}
    </DialogContent>
  </Dialog>
}
