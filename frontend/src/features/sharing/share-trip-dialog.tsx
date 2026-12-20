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
  const [confirmRotate, setConfirmRotate] = useState(false)
  const [link, setLink] = useState('')
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState<MessageKey>()
  const [error, setError] = useState<MessageKey>()
  const input = useRef<HTMLInputElement>(null)
  const busy = useRef(false)
  const attempt = useRef(0)

  async function createLink() {
    if (busy.current) return
    busy.current = true
    attempt.current += 1
    // The server might rotate the key before a response reaches us.
    setConfirmRotate(false)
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

  return <Dialog onOpenChange={() => { setNotice(undefined); setConfirmRotate(false); setShowEditors(false) }}>
    <DialogTrigger asChild>
      <Button size="sm" aria-label={t('shareTrip')} className="min-h-10 px-2.5 sm:px-3">
        <ArrowUpRight aria-hidden="true" className="hidden lg:block" />
        <span aria-hidden="true" className="lg:hidden">{t('shareShort')}</span>
        <span aria-hidden="true" className="hidden lg:inline">{t('shareTrip')}</span>
      </Button>
    </DialogTrigger>
    <DialogContent closeLabel={t('close')} className="max-h-[90dvh] overflow-y-auto bg-card">
      <DialogHeader>
        <DialogTitle>{t('shareTrip')}</DialogTitle>
        <DialogDescription>{t('shareDescription')}</DialogDescription>
      </DialogHeader>
      {link && <div className="grid min-w-0 gap-2">
        <Label htmlFor="read-only-link">{t('shareReadOnlyLink')}</Label>
        <Input id="read-only-link" ref={input} value={link} readOnly spellCheck={false} dir="ltr" />
      </div>}
      <p className="text-sm text-muted-foreground">{t('rotateNote')}</p>
      {notice && <p role="status" className="text-sm">{t(notice)}</p>}
      {error && <p role="alert" className="text-sm text-destructive">{t(error)}</p>}
      <DialogFooter>
        {confirmRotate && <Button type="button" variant="outline" onClick={() => setConfirmRotate(false)}>{t('shareCancelRotate')}</Button>}

        {link && <Button type="button" variant="outline" disabled={pending} onClick={() => void copyLink()}>{t('copyLink')}</Button>}
        <Button type="button" disabled={pending} onClick={() => link && !confirmRotate ? setConfirmRotate(true) : void createLink()}>
          {t(pending ? 'creatingLink' : confirmRotate ? 'shareConfirmRotate' : link ? 'rotateShareLink' : 'createShareLink')}
        </Button>
      </DialogFooter>
      <Button type="button" variant="outline" aria-expanded={showEditors}
        onClick={() => setShowEditors(value => !value)}>{t('editorsManage')}</Button>
      {showEditors && <EditorAccess tripId={tripId} />}
    </DialogContent>
  </Dialog>
}
