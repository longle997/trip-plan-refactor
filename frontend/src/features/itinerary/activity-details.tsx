import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, MapPin } from 'lucide-react'
import { useLanguage } from '@/shared/lib/i18n'
import { cn } from '@/shared/lib/utils'
import { itineraryMapLink } from './itinerary-map'

export const itineraryChipClass = 'inline-flex min-h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] border border-border-subtle bg-card px-2.5 py-1.5 text-[13px] font-semibold leading-tight text-[#59695e] hover:border-[#b7c6b9] hover:bg-[#f8faf6] aria-expanded:bg-secondary md:min-h-7 md:px-[7px] md:py-[3px] md:text-xs'

export const moreTriggerClass = 'relative flex size-9 shrink-0 cursor-pointer list-none items-center justify-center rounded-[8px] border border-border-subtle bg-card p-0 text-[#59695e] shadow-none after:absolute after:-inset-1 after:content-[\'\'] hover:border-[#b7c6b9] hover:bg-[#f8faf6] focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden [&_svg]:size-5'

export const moreMenuClass = 'absolute right-0 z-20 mt-1 grid min-w-[170px] gap-0.5 rounded-[9px] border border-border-subtle bg-card p-[5px] shadow-[0_8px_22px_#20342b24] [&_button]:min-h-11 [&_button]:justify-start [&_button]:border-transparent [&_button]:bg-transparent [&_button]:shadow-none hover:[&_button]:bg-muted md:[&_button]:min-h-8'

export const moreMenuItemClass = 'min-h-11 justify-start border-transparent px-2 text-sm shadow-none hover:bg-muted md:min-h-8'

export const rowEditClass = 'size-8 rounded-[8px] border border-[#d8e4d9] bg-[#f4f7f3] text-[#59695e] shadow-none hover:border-[#b7c6b9] hover:bg-[#f8faf6]'

export const rowDeleteClass = 'size-8 rounded-[8px] border-destructive bg-[#fef3f2] text-destructive shadow-none hover:bg-[#fef3f2]'

export function MoreMenu({ label, children, className }: {
  label: string; children: ReactNode; className?: string
}) {
  const details = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const current = details.current
    if (!current) return undefined
    const node: HTMLDetailsElement = current
    function onPointerDown(event: PointerEvent) {
      if (node.open && !node.contains(event.target as Node)) node.open = false
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && node.open) {
        node.open = false
        node.querySelector('summary')?.focus()
      }
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [])
  return <details ref={details} className={cn('group relative', className)}>
    <summary className={moreTriggerClass} aria-label={label} title={label}>
      <ChevronDown aria-hidden="true" className="size-5 group-open:rotate-180" />
    </summary>
    <div className={moreMenuClass} onClick={event => {
      if ((event.target as HTMLElement).closest('button') && details.current) details.current.open = false
    }}>{children}</div>
  </details>
}

export function ActivityPlace({ value, extra, children, className }: {
  value: string; extra?: ReactNode; children?: ReactNode; className?: string
}) {
  const { t } = useLanguage()
  const map = itineraryMapLink(value)
  if (!value.trim() && !extra && !children) return null
  return <div className={cn('min-w-0 text-sm', className)}>
    {value.trim() ? <span className="wrap-break-word text-muted-foreground">
      <MapPin aria-hidden="true" className="mr-1 inline size-4 md:hidden" />{value}
    </span> : null}
    {children}
    {(map || extra) ? <div className="mt-2 flex w-full flex-wrap items-center justify-end gap-2 md:mt-1.5 md:justify-start">
      {map ? <a href={map} target="_blank" rel="noopener noreferrer" className={itineraryChipClass}>
        <MapPin aria-hidden="true" className="size-3.5" />{t('viewMap')}
      </a> : null}
      {extra}
    </div> : null}
  </div>
}

export function ActivityNotes({ value }: { value: string }) {
  const { t } = useLanguage()
  const [open, setOpen] = useState(false)
  const noteId = useId()
  if (!value.trim()) return null
  return <div className="min-w-0">
    <button type="button" aria-expanded={open} aria-controls={noteId}
      onClick={() => setOpen(value => !value)} className={cn(itineraryChipClass, open && 'bg-secondary')}>
      {t('notes')} <ChevronDown aria-hidden="true" className={cn('size-3.5', open && 'rotate-180')} />
    </button>
    <p id={noteId} hidden={!open} className="mt-2 wrap-break-word whitespace-pre-wrap text-sm text-muted-foreground">{value}</p>
  </div>
}
