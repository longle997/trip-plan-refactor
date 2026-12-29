import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { ImageIcon, Paperclip } from 'lucide-react'
import { tripApi } from '@/shared/lib/api'
import type { Trip, TripAttachment } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/ui/dialog'

type ReadState = {
  tripId: string; viewKey?: string; revision: number; items: TripAttachment[]
  editable?: boolean; onTrip?: (trip: Trip) => void
}

const AttachmentContext = createContext<ReadState | null>(null)

export function TripAttachmentScope({ tripId, revision, viewKey, editable, onTrip, children }: {
  tripId: string; revision: number; viewKey?: string; editable?: boolean
  onTrip?: (trip: Trip) => void; children: ReactNode
}) {
  const [data, setData] = useState<ReadState>()
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const { language } = useLanguage()
  useEffect(() => {
    const request = new AbortController()
    setError(false)
    tripApi.listAttachments(tripId, request.signal, viewKey)
      .then(items => { if (!request.signal.aborted && Array.isArray(items)) setData({ tripId, revision, viewKey, items, editable, onTrip }) })
      .catch(() => { if (!request.signal.aborted) setError(true) })
    return () => request.abort()
  }, [tripId, revision, viewKey, attempt])
  const current = data && data.tripId === tripId && data.viewKey === viewKey && data.revision === revision
    ? { ...data, editable, onTrip } : null
  return <AttachmentContext.Provider value={current}>
    {error && <div role="status" className="mb-2 flex flex-wrap items-center gap-2 px-2 text-sm text-muted-foreground">
      {language === 'vi' ? 'Không thể tải danh sách tệp đính kèm.' : 'Could not load the attachment list.'}
      <Button type="button" variant="outline" onClick={() => setAttempt(value => value + 1)}>
        {language === 'vi' ? 'Thử lại' : 'Retry'}
      </Button>
    </div>}
    {children}
  </AttachmentContext.Provider>
}

function ProtectedPicture({ item, tripId, viewKey, label, className, quiet }: {
  item: TripAttachment; tripId: string; viewKey?: string; label: string; className?: string; quiet?: boolean
}) {
  const { language } = useLanguage()
  const [src, setSrc] = useState('')
  const [error, setError] = useState(false)
  useEffect(() => {
    const request = new AbortController()
    let url = ''
    setSrc('')
    setError(false)
    tripApi.readAttachment(tripId, item.id, item.mimeType, request.signal, viewKey)
      .then(blob => {
        if (!request.signal.aborted) {
          url = URL.createObjectURL(blob)
          setSrc(url)
        }
      })
      .catch(() => { if (!request.signal.aborted) setError(true) })
    return () => {
      request.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [tripId, item.id, item.mimeType, viewKey])
  if (error) return quiet ? <span className={cn('block bg-destructive/10', className)} aria-hidden="true" />
    : <p role="status" className="text-sm text-destructive">
      {language === 'vi' ? 'Không thể mở hình ảnh. Hãy kiểm tra quyền truy cập hoặc mở lại.' : 'Could not open this image. Check access or reopen it.'}
    </p>
  if (!src) return quiet
    ? <span className={cn('block animate-pulse bg-muted', className)} aria-hidden="true" />
    : <p role="status" className="text-sm text-muted-foreground">{language === 'vi' ? 'Đang tải ảnh…' : 'Loading image…'}</p>
  return <img src={src} alt={label} onError={() => setError(true)} className={className} />
}

export function EntryAttachments({ targetId, title, receipt = false, emptyLabel, wide = false }: {
  targetId: string; title: string; receipt?: boolean; emptyLabel?: string; wide?: boolean
}) {
  const scope = useContext(AttachmentContext)
  const { language, t } = useLanguage()
  const [open, setOpen] = useState<number | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [pending, setPending] = useState(false)
  if (!scope) return null
  const items = scope.items.filter(item => (receipt ? item.expenseId : item.entryId) === targetId)
  if (!items.length) return emptyLabel
    ? <span className="rounded-md bg-secondary px-2 py-1 text-xs text-muted-foreground">{emptyLabel}</span>
    : null
  const label = receipt ? (language === 'vi' ? 'Hóa đơn' : 'Receipt')
    : (language === 'vi' ? `${items.length} ảnh` : `${items.length} ${items.length === 1 ? 'photo' : 'photos'}`)
  const Icon = receipt ? Paperclip : ImageIcon
  const viewing = open != null ? items[open] : undefined
  const canDelete = Boolean(scope.editable && !receipt && viewing)
  async function removePhoto() {
    if (!scope || !viewing || pending) return
    setPending(true)
    try {
      await tripApi.deleteAttachment(scope.tripId, viewing.id, scope.revision)
      const next = await tripApi.get(scope.tripId, undefined, scope.viewKey)
      scope.onTrip?.(next)
      setConfirmDelete(false)
      setOpen(null)
    } finally {
      setPending(false)
    }
  }
  return <>
    <ul className={cn('flex flex-wrap gap-2', wide && 'grid grid-cols-1')}>
      {items.map((item, index) => <li key={item.id} className={wide ? 'min-w-0' : undefined}>
        <button type="button" className={cn(
          'overflow-hidden rounded-md border border-border-subtle bg-muted p-0 focus-visible:ring-2 focus-visible:ring-ring',
          wide ? 'block w-full' : 'block shrink-0',
        )}
          aria-label={`${label}: ${title} · ${index + 1}`}
          onClick={() => { setConfirmDelete(false); setOpen(index) }}>
          <ProtectedPicture item={item} tripId={scope.tripId} viewKey={scope.viewKey} label="" quiet
            className={wide ? 'aspect-[4/3] max-h-40 w-full object-cover object-top' : 'h-[72px] w-24 object-cover object-top'} />
        </button>
      </li>)}
    </ul>
    <Dialog open={open != null} onOpenChange={next => { if (!next) { setOpen(null); setConfirmDelete(false) } }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto overscroll-contain bg-card"
        closeLabel={language === 'vi' ? 'Đóng' : 'Close'}>
        <DialogHeader>
          <DialogTitle className="inline-flex items-center gap-2"><Icon aria-hidden="true" className="size-4" />{label}</DialogTitle>
          <DialogDescription>{title}{viewing && items.length > 1 ? ` · ${(open ?? 0) + 1} / ${items.length}` : ''}</DialogDescription>
        </DialogHeader>
        {viewing && <ProtectedPicture item={viewing} tripId={scope.tripId} viewKey={scope.viewKey}
          label={`${title} · ${(open ?? 0) + 1}`} className="max-h-96 w-full rounded-lg object-contain" />}
        {items.length > 1 && <div className="flex justify-between gap-2">
          <Button type="button" variant="outline" disabled={(open ?? 0) <= 0} onClick={() => { setConfirmDelete(false); setOpen(index => Math.max(0, (index ?? 0) - 1)) }}>‹</Button>
          <Button type="button" variant="outline" disabled={(open ?? 0) >= items.length - 1} onClick={() => { setConfirmDelete(false); setOpen(index => Math.min(items.length - 1, (index ?? 0) + 1)) }}>›</Button>
        </div>}
        {canDelete && (confirmDelete
          ? <div className="grid gap-2">
            <p className="text-sm text-muted-foreground">{t('confirmDeletePhoto')}</p>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" disabled={pending} onClick={() => setConfirmDelete(false)}>{t('cancel')}</Button>
              <Button type="button" variant="destructive" disabled={pending} onClick={() => void removePhoto()}>{t('deletePhoto')}</Button>
            </div>
          </div>
          : <Button type="button" variant="outline" className="justify-self-end text-destructive" onClick={() => setConfirmDelete(true)}>
            {t('deletePhoto')}
          </Button>)}
      </DialogContent>
    </Dialog>
  </>
}
