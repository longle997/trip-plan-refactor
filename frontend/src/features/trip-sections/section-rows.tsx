import { Ellipsis, MapPin, Pencil, Trash2 } from 'lucide-react'
import type { SectionEntry } from '@/shared/lib/contracts'
import { formatDate } from '@/shared/lib/dates'
import { useLanguage } from '@/shared/lib/i18n'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { itineraryMapLink } from '../itinerary/itinerary-map'
import type { Field } from './fields'

export function SectionRows({ rows, fields, custom, editable, edit }: {
  rows: SectionEntry[]; fields: Field[]; custom: boolean; editable: boolean
  edit: (row: SectionEntry, trigger: HTMLElement, remove?: boolean) => void
}) {
  const { t, locale } = useLanguage()
  const label = (field: Field['label']) => typeof field === 'string' ? t(field) : field.text
  const title = (row: SectionEntry) => row.values.name || t('sectionUntitled')
  function value(row: SectionEntry, field: Field) {
    const raw = row.values[field.key]
    if (!raw) return '—'
    const choice = field.choices?.find(item => item.value === raw)
    if (choice) return label(choice.label)
    if (field.type === 'date') return formatDate(raw, locale)
    if (field.type === 'amount') return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(Number(raw))
    const url = field.type === 'location' ? itineraryMapLink(raw) : null
    return url ? <div className="grid gap-1.5">
      <span>{raw}</span><a href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-9 w-fit items-center gap-1 rounded-md border border-border px-2 text-xs font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
        <MapPin className="size-3" aria-hidden="true" />{t('sectionMap')}
      </a>
    </div> : raw
  }

  function actions(row: SectionEntry) {
    return editable && <details className="relative w-fit">
      <summary className="flex size-11 cursor-pointer list-none items-center justify-center rounded-md border border-border bg-card hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={t('sectionEdit') + ' / ' + t('sectionRemove') + ': ' + title(row)}><Ellipsis aria-hidden="true" className="size-4" /></summary>
      <div className="grid min-w-28 gap-1 pt-1">
        <Button type="button" variant="outline" className="min-h-11 justify-start" onClick={event => open(row, event.currentTarget)}>
          <Pencil aria-hidden="true" />{t('sectionEdit')}
        </Button>
        <Button type="button" variant="outline" className="min-h-11 justify-start text-destructive" onClick={event => open(row, event.currentTarget, true)}>
          <Trash2 aria-hidden="true" />{t('sectionRemove')}
        </Button>
      </div>
    </details>
  }

  function open(row: SectionEntry, button: HTMLButtonElement, remove?: boolean) {
    const details = button.closest('details')
    const trigger = details?.querySelector('summary') ?? button
    if (details) details.open = false
    edit(row, trigger, remove)
  }

  return <>
    {custom && <p className="text-sm text-muted-foreground md:hidden">{t('scrollForColumns')} ↔</p>}
    <div className={cn('rounded-lg border border-border', custom ? 'overflow-x-auto' : 'hidden overflow-x-auto md:block')}
      tabIndex={custom ? 0 : undefined} aria-label={custom ? t('scrollForColumns') : undefined}>
      <table className={cn('w-full border-collapse text-left text-sm', custom && 'min-w-max')}>
        <thead className="bg-secondary"><tr>
          <th scope="col" className="w-10 px-3 py-3">#</th>
          {fields.map(field => <th key={field.key} scope="col" className="min-w-24 border-l border-border/60 px-3 py-3">{label(field.label)}</th>)}
          {editable && <td className="w-14" />}
        </tr></thead>
        <tbody>{rows.map((row, index) => <tr key={row.id} className="border-t border-border odd:bg-card even:bg-muted/30">
          <td className="px-3 py-2 align-top text-muted-foreground">{index + 1}</td>
          {fields.map(field => field.key === 'name'
            ? <th key={field.key} scope="row" className="max-w-52 px-3 py-2 align-top break-words">{title(row)}</th>
            : <td key={field.key} className="max-w-56 px-3 py-2 align-top break-words">{value(row, field)}</td>)}
          {editable && <td className="p-1 align-top">{actions(row)}</td>}
        </tr>)}</tbody>
      </table>
    </div>
    {!custom && <ul className="grid gap-2.5 md:hidden">{rows.map(row => <li key={row.id} className="rounded-lg border border-border bg-card p-3">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-base font-bold break-words">{title(row)}</p>
        {actions(row)}
      </div>
      <dl className="divide-y divide-border">{fields.filter(field => field.key !== 'name').map(field => <div key={field.key} className="py-2">
        <dt className="text-xs text-muted-foreground">{label(field.label)}</dt>
        <dd className="mt-0.5 text-sm break-words">{value(row, field)}</dd>
      </div>)}</dl>
    </li>)}</ul>}
  </>
}
