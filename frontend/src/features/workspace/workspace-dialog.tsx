import { useState, type ReactNode } from 'react'
import { ApiError } from '@/shared/lib/api'
import { useLanguage } from '@/shared/lib/i18n'
import type { MessageKey } from '@/shared/lib/messages'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'

export function WorkspaceDialog({ title, description, submitLabel = 'saveSettings', close, save, destructive, disabled, children }: {
  title: MessageKey; description: MessageKey; submitLabel?: MessageKey; close: () => void
  save: () => Promise<void>; destructive?: boolean; disabled?: boolean; children?: ReactNode
}) {
  const { t } = useLanguage()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<MessageKey>()
  const rejected = error === 'staleWorkspace' || error === 'workspacePermission'

  return <Dialog open onOpenChange={open => { if (!open && !pending) close() }}>
    <DialogContent mobileSheet overlayClassName="bg-foreground/35 backdrop-blur-[2px]"
      className="max-h-[94dvh] overflow-y-auto overscroll-contain bg-card sm:max-w-[460px]" closeLabel={t('close')} showCloseButton={!pending}
      onEscapeKeyDown={event => { if (pending) event.preventDefault() }}
      onPointerDownOutside={event => { if (pending) event.preventDefault() }}>
      <DialogHeader className="pr-11 text-left"><DialogTitle className="font-serif text-2xl font-normal">{t(title)}</DialogTitle><DialogDescription>{t(description)}</DialogDescription></DialogHeader>
      <form className="grid gap-4" onSubmit={async event => {
        event.preventDefault()
        if (pending || disabled || rejected) return
        setPending(true)
        setError(undefined)
        try { await save(); close() }
        catch (cause) {
          const status = cause instanceof ApiError ? cause.status : 0
          setError(status === 409 ? 'staleWorkspace' : [401, 403, 404].includes(status) ? 'workspacePermission'
            : status === 422 ? 'invalidRequest' : 'saveError')
          setPending(false)
        }
      }}>
        {children && <fieldset disabled={pending} className="grid gap-3">{children}</fieldset>}
        {error && <p role="alert" className="text-sm text-destructive">{t(error)}</p>}
        <DialogFooter className="flex-row flex-wrap justify-end [&>button]:min-h-11">
          <DialogClose asChild><Button type="button" variant="outline" disabled={pending}>{t('cancel')}</Button></DialogClose>
          <Button type="submit" variant={destructive ? 'destructive' : 'default'} disabled={pending || disabled || rejected}>
            {t(pending ? 'saving' : submitLabel)}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}
