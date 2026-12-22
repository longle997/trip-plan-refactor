import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { ImageIcon, Paperclip } from 'lucide-react'
import { tripApi } from '@/shared/lib/api'
import type { TripAttachment } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import { Button } from '@/shared/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/shared/ui/dialog'

type ReadState = { tripId: string; viewKey?: string; revision: number; items: TripAttachment[] }

const AttachmentContext = createContext<ReadState | null>(null)

export function TripAttachmentScope({ tripId, revision, viewKey, children }: {
  tripId: string; revision: number; viewKey?: string; children: ReactNode
}) {
  const [data, setData] = useState<ReadState>()
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const { language } = useLanguage()
  useEffect(() => {
    const request = new AbortController()
    setError(false)
    tripApi.listAttachments(tripId, request.signal, viewKey)
      .then(items => { if (!request.signal.aborted && Array.isArray(items)) setData({ tripId, revision, viewKey, items }) })
      .catch(() => { if (!request.signal.aborted) setError(true) })
    return () => request.abort()
  }, [tripId, revision, viewKey, attempt])
  const current = data && data.tripId === tripId && data.viewKey === viewKey && data.revision === revision ? data : null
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

function ProtectedPicture({ item, tripId, viewKey, label }: {
  item: TripAttachment; tripId: string; viewKey?: string; label: string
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
  if (error) return <p role="status" className="text-sm text-destructive">
    {language === 'vi' ? 'Không thể mở hình ảnh. Hãy kiểm tra quyền truy cập hoặc mở lại.' : 'Could not open this image. Check access or reopen it.'}
  </p>
  if (!src) return <p role="status" className="text-sm text-muted-foreground">{language === 'vi' ? 'Đang tải ảnh…' : 'Loading image…'}</p>
  return <img src={src} alt={label} onError={() => setError(true)} className="max-h-96 w-full rounded-lg object-contain" />
}

export function EntryAttachments({ targetId, title, receipt = false, emptyLabel }: { targetId: string; title: string; receipt?: boolean; emptyLabel?: string }) {
  const scope = useContext(AttachmentContext)
  const { language } = useLanguage()
  if (!scope) return null
  const items = scope.items.filter(item => (receipt ? item.expenseId : item.entryId) === targetId)
  if (!items.length) return emptyLabel
    ? <span className="rounded-md bg-secondary px-2 py-1 text-xs text-muted-foreground">{emptyLabel}</span>
    : null
  const label = receipt ? (language === 'vi' ? 'Hóa đơn' : 'Receipt')
    : (language === 'vi' ? `${items.length} ảnh` : `${items.length} ${items.length === 1 ? 'photo' : 'photos'}`)
  const Icon = receipt ? Paperclip : ImageIcon
  return <Dialog>
    <DialogTrigger asChild><Button type="button" variant="outline" size="sm" className="mt-1 h-11 lg:h-8"
      aria-label={`${label}: ${title}`}><Icon aria-hidden="true" />{label}</Button></DialogTrigger>
    <DialogContent className="max-h-[90dvh] overflow-y-auto overscroll-contain bg-card"
      closeLabel={language === 'vi' ? 'Đóng' : 'Close'}>
      <DialogHeader>
        <DialogTitle>{label}</DialogTitle>
        <DialogDescription>{title}</DialogDescription>
      </DialogHeader>
      <ul className="grid gap-3">{items.map((item, index) => <li key={item.id}>
        <ProtectedPicture item={item} tripId={scope.tripId} viewKey={scope.viewKey} label={`${title} · ${index + 1}`} />
      </li>)}</ul>
    </DialogContent>
  </Dialog>
}
