import { useId, useState } from 'react'
import { ChevronDown, MapPin } from 'lucide-react'
import { useLanguage } from '@/shared/lib/i18n'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { itineraryMapLink } from './itinerary-map'

export function ActivityPlace({ value, className }: { value: string; className?: string }) {
  const { t } = useLanguage()
  const map = itineraryMapLink(value)
  if (!value.trim()) return null
  return <div className={cn('flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground', className)}>
    <span className="w-full wrap-break-word md:w-auto"><MapPin aria-hidden="true" className="mr-1 inline size-4 md:hidden" />{value}</span>
    {map && <Button asChild variant="outline" size="sm" className="min-h-11 border-border bg-card px-3 md:h-7 md:min-h-7 md:px-2 md:text-xs">
      <a href={map} target="_blank" rel="noopener noreferrer"><MapPin aria-hidden="true" />{t('viewMap')}</a>
    </Button>}
  </div>
}

export function ActivityNotes({ value }: { value: string }) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const noteId = useId()
  if (!value.trim()) return null
  return <div className="min-w-0">
    <Button type="button" variant="outline" size="sm" aria-expanded={open} aria-controls={noteId}
      onClick={() => setOpen(value => !value)} className="min-h-11 border-border bg-card px-3 md:h-7 md:min-h-7 md:px-2 md:text-xs">
      {t('notes')} <ChevronDown aria-hidden="true" className={cn(open && 'rotate-180')} />
    </Button>
    <p id={noteId} hidden={!open} className="mt-2 wrap-break-word whitespace-pre-wrap text-sm text-muted-foreground">{value}</p>
  </div>
}
