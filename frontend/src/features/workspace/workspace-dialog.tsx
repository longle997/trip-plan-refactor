import { useState, type ReactNode } from 'react'
import { ApiError } from '@/shared/lib/api'
import { useLanguage } from '@/shared/lib/i18n'
import type { MessageKey } from '@/shared/lib/messages'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/shared/ui/dialog'

export function WorkspaceDialog({ title, description, submitLabel = 'saveSettings', close, save, destructive, disabled, children, hideDescription, submitIcon, saveAlternative, layout, invalidMessage = 'invalidRequest', beforeSave, back, contentClassName }: {
  title: MessageKey; description: MessageKey; submitLabel?: MessageKey; close: () => void
  save: () => Promise<void>; destructive?: boolean; disabled?: boolean; children?: ReactNode
  hideDescription?: boolean; submitIcon?: ReactNode
  saveAlternative?: (value: string) => Promise<void>; layout?: "add-section" | "focused" | "compact"; invalidMessage?: MessageKey
  beforeSave?: () => boolean; back?: () => void; contentClassName?: string
}) {
  const { t } = useLanguage()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<MessageKey>()
  const rejected = error === 'staleWorkspace' || error === 'workspacePermission'
  const compact = layout === 'compact'
  const focused = layout === 'focused' || compact

  return <Dialog open onOpenChange={open => { if (!open && !pending) close() }}>
    <DialogContent mobileSheet overlayClassName={'bg-foreground/35 ' + (layout === 'add-section' ? '' : focused ? 'max-sm:backdrop-blur-[2px]' : 'backdrop-blur-[2px]')}
      className={cn('max-h-[94dvh] overflow-y-auto overscroll-contain bg-card sm:max-w-[460px]' + (layout ? ' border-input rounded-xl' : '') + (layout === 'add-section' ? ' gap-0 [&>[data-slot=dialog-close]]:top-3 sm:[&>[data-slot=dialog-close]]:top-6 sm:[&>[data-slot=dialog-close]]:right-6 sm:[&>[data-slot=dialog-close]]:size-8' : focused ? ' max-sm:pb-[max(2.125rem,env(safe-area-inset-bottom))]' : '') + (compact ? ' max-sm:pt-5 max-sm:[&>[data-slot=dialog-close]]:top-5' : ''), contentClassName)} closeLabel={t('close')} showCloseButton={!pending}
      onEscapeKeyDown={event => { if (pending) event.preventDefault() }}
      onPointerDownOutside={event => { if (pending || back) event.preventDefault() }}>
      <DialogHeader className={'pr-11 text-left' + (compact ? ' max-sm:min-h-11' : '')}><DialogTitle className={(layout === 'add-section' ? 'font-sans' : focused ? 'font-serif sm:font-sans' : 'font-serif') + ' text-2xl font-normal'}>{t(title)}</DialogTitle><DialogDescription className={hideDescription ? 'sr-only' : compact ? '-mr-11 max-sm:pt-3 sm:text-[13px]' : undefined}>{t(description)}</DialogDescription></DialogHeader>
      <form className={compact ? 'grid gap-8 max-sm:gap-[18px]' : layout ? 'grid gap-8' : 'grid gap-4'} onSubmit={async event => {
        event.preventDefault()
        const submitter = (event.nativeEvent as SubmitEvent).submitter
        const alternative = submitter instanceof HTMLButtonElement && submitter.name === 'dialog-alternative'
          ? submitter.value : undefined
        const action = alternative && saveAlternative ? () => saveAlternative(alternative) : save
        if (pending || rejected || (disabled && action === save)) return
        if (beforeSave && !beforeSave()) return
        setPending(true)
        setError(undefined)
        try { await action(); close() }
        catch (cause) {
          const status = cause instanceof ApiError ? cause.status : 0
          setError(status === 409 ? 'staleWorkspace' : [401, 403, 404].includes(status) ? 'workspacePermission'
            : status === 422 ? invalidMessage : 'saveError')
          setPending(false)
        }
      }}>
        {children && <fieldset disabled={pending || Boolean(saveAlternative && rejected)} className="grid min-w-0 gap-3">{children}</fieldset>}
        {error && <p role="alert" className="text-sm text-destructive">{t(error)}</p>}
        <DialogFooter className={"flex-row flex-wrap justify-end [&>button]:min-h-11" + (layout ? " sm:[&>button]:min-h-9" : "")}>
          {back
            ? <Button key="back" autoFocus type="button" variant="outline" className={layout ? "border-input bg-card" : undefined} disabled={pending} onClick={back}>{t('back')}</Button>
            : <DialogClose key="cancel" asChild><Button type="button" variant="outline" className={layout ? "border-input bg-card" : undefined} disabled={pending}>{t('cancel')}</Button></DialogClose>}
          <Button type="submit" variant={destructive ? 'destructive' : 'default'} disabled={pending || disabled || rejected}
            // The second click of a double-click must not confirm a destructive step it just revealed.
            onClick={destructive ? event => { if (event.detail > 1) event.preventDefault() } : undefined}>
            {!pending && submitIcon}{t(pending ? 'saving' : submitLabel)}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}
