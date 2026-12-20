import { ChevronDown, MapPin, Pencil, Trash2 } from 'lucide-react'
import type { SectionEntry } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import { Button } from '@/shared/ui/button'
import { itineraryMapLink } from '../itinerary/itinerary-map'
import { formatNavigationDate } from '../itinerary/navigation-date'
import type { Field } from './fields'

export type EditRow = (row: SectionEntry, trigger: HTMLElement, remove?: boolean) => void

export function useRowPresentation() {
  const { t, locale } = useLanguage()
  const label = (field: Field['label']) => typeof field === 'string' ? t(field) : field.text
  const title = (row: SectionEntry) => row.values.name || t('sectionUntitled')
  const date = (value: string) => <time dateTime={value}>{formatNavigationDate(value, locale)}</time>
  const clock = (value: string) => <time dateTime={value}>{value}</time>
  const amount = (value: string) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(Number(value))
  const map = (value: string) => {
    const url = itineraryMapLink(value)
    return url && <a href={url} target="_blank" rel="noreferrer"
      className="inline-flex min-h-9 w-fit max-w-full items-center gap-1 rounded-md border border-border-subtle px-2 text-xs font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
      <MapPin className="size-3 shrink-0" aria-hidden="true" />{t('sectionMap')}
    </a>
  }
  function value(row: SectionEntry, field: Field) {
    const raw = row.values[field.key]
    if (!raw) return '—'
    const choice = field.choices?.find(item => item.value === raw)
    if (choice) return label(choice.label)
    if (field.type === 'date') return date(raw)
    if (field.type === 'time') return clock(raw)
    if (field.type === 'amount') return amount(raw)
    if (field.type === 'location') return <div className="grid gap-1.5"><span>{raw}</span>{map(raw)}</div>
    return raw
  }
  return { label, title, date, clock, amount, map, value }
}

export function RowActions({ row, edit, disclosure = false }: { row: SectionEntry; edit: EditRow; disclosure?: boolean }) {
  const { t } = useLanguage()
  const { title } = useRowPresentation()
  function open(button: HTMLButtonElement, remove?: boolean) {
    const details = disclosure ? button.closest('details') : null
    const trigger = details?.querySelector('summary') ?? button
    if (details) details.open = false
    edit(row, trigger, remove)
  }
  if (disclosure) return <details className="group relative shrink-0">
    <summary className="flex size-11 cursor-pointer list-none items-center justify-center rounded-md border border-border-subtle bg-card hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden"
      aria-label={t('sectionEdit') + ' / ' + t('sectionRemove') + ': ' + title(row)}>
      <ChevronDown aria-hidden="true" className="size-4 group-open:rotate-180" />
    </summary>
    <div className="absolute right-0 z-[2] mt-1 grid min-w-max gap-1 rounded-lg border border-border-subtle bg-card p-1.5 shadow-md">
      <Button type="button" variant="ghost" className="min-h-11 justify-start" onClick={event => open(event.currentTarget)}>
        <Pencil aria-hidden="true" />{t('sectionEdit')}
      </Button>
      <Button type="button" variant="ghost" className="min-h-11 justify-start text-destructive" onClick={event => open(event.currentTarget, true)}>
        <Trash2 aria-hidden="true" />{t('sectionRemove')}
      </Button>
    </div>
  </details>
  return <div className="inline-flex shrink-0 gap-1">
    <Button type="button" variant="outline" size="icon-sm" className="size-11 border-border-subtle bg-card md:size-8" aria-label={t('sectionEdit')} title={t('sectionEdit')}
      onClick={event => open(event.currentTarget)}><Pencil aria-hidden="true" /></Button>
    <Button type="button" variant="outline" size="icon-sm" className="size-11 border-destructive/50 bg-card text-destructive md:size-8" aria-label={t('sectionRemove')} title={t('sectionRemove')}
      onClick={event => open(event.currentTarget, true)}><Trash2 aria-hidden="true" /></Button>
  </div>
}
