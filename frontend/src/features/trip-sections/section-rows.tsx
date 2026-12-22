import { EntryAttachments } from '@/features/attachments/trip-attachments'
import { BedDouble, CarFront, Clock3, ImageIcon, MapPin, Phone, Plus, UserRound } from 'lucide-react'
import type { EntryKind, SectionEntry } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { RowActions, useRowPresentation, type EditRow } from './row-presentation'
import { sectionCopy } from './section-copy'
import type { Field } from './fields'

const rentalOrder = ['name', 'pickupDate', 'returnDate', 'location', 'phone']
const fieldIcons = { name: UserRound, mode: CarFront, start: Clock3, arrival: Clock3, pickup: MapPin, location: MapPin, phone: Phone } as const

export function SectionRows({ rows, fields, kind, editable, edit, addPhoto }: {
  rows: SectionEntry[]; fields: Field[]; kind: EntryKind; editable: boolean; edit: EditRow; addPhoto: (row: SectionEntry, trigger: HTMLElement) => void
}) {
  const { t, language } = useLanguage()
  const { label, title, date, value } = useRowPresentation()
  const copy = sectionCopy[language]
  const custom = kind === 'custom'
  const numbered = kind === 'lodging'
  const byKey = new Map(fields.map(field => [field.key, field]))
  const tableFields = kind === 'ride'
    ? fields.filter(field => field.key !== 'date' && field.key !== 'arrivalDate')
    : kind === 'rental' ? [
      ...rentalOrder.flatMap(key => { const field = byKey.get(key); return field ? [field] : [] }),
      ...fields.filter(field => !rentalOrder.includes(field.key)),
    ] : fields
  const groupedKeys = kind === 'ride' ? ['start', 'arrival'] : kind === 'rental' ? ['pickupDate', 'returnDate'] : []

  function cell(row: SectionEntry, field: Field) {
    const paired = kind === 'ride' && (field.key === 'start' ? row.values.date : field.key === 'arrival' ? row.values.arrivalDate : '')
    return paired
      ? <div className="grid whitespace-nowrap"><span className="font-semibold tabular-nums">{value(row, field)}</span><span className="text-xs text-muted-foreground">{date(paired)}</span></div>
      : value(row, field)
  }

  function detail(row: SectionEntry, field: Field) {
    return <div key={field.key} className="min-w-0 py-2">
      <dt className="text-xs text-muted-foreground">{label(field.label)}</dt>
      <dd className="mt-0.5 text-sm wrap-break-word">{cell(row, field)}</dd>
    </div>
  }

  function photos(row: SectionEntry, mobile = false) {
    return <div className={cn('flex flex-wrap items-center gap-2', mobile && 'justify-between border-t border-border-subtle pt-3')}>
      <div className="flex flex-wrap items-center gap-2">
        {mobile && <span className="text-xs text-muted-foreground">{t('entryPhotos')}</span>}
        <EntryAttachments targetId={row.id} title={title(row)} emptyLabel={t('noEntryPhotos')} />
      </div>
      {editable && <Button variant="outline" size="sm" type="button" className="h-11 lg:h-8"
        aria-label={t('addEntryPhoto') + ': ' + title(row)}
        onClick={event => addPhoto(row, event.currentTarget)}><Plus aria-hidden="true" />{t('addEntryPhoto')}</Button>}
    </div>
  }

  return <>
    {custom && <p className="text-xs text-muted-foreground md:hidden">{t('scrollForColumns')} ↔</p>}
    <div className={cn('min-w-0 max-w-full overflow-x-auto rounded-lg border border-border-subtle', !custom && 'hidden md:block')}
      tabIndex={custom ? 0 : undefined} aria-label={custom ? t('scrollForColumns') : undefined}>
      <table className={cn('w-full border-collapse text-left text-sm', custom && 'min-w-max')}>
        <thead className={custom ? 'bg-muted' : 'bg-secondary'}><tr>
          {numbered && <th scope="col" className="w-10 px-2 py-2.5">#</th>}
          {tableFields.map(field => {
            const Icon = kind === 'lodging' && field.key === 'name' ? BedDouble : fieldIcons[field.key as keyof typeof fieldIcons]
            return <th key={field.key} scope="col" className="min-w-20 border-l border-border/55 px-2 py-2.5 text-xs font-semibold first:border-l-0 md:px-3">
              <span className="inline-flex items-center gap-1">{Icon && <Icon className="size-3 shrink-0" aria-hidden="true" />}{label(field.label)}</span>
            </th>
          })}
          {numbered && <th scope="col" className="min-w-32 border-l border-border/55 px-3 py-2.5 text-xs font-semibold">
            <span className="inline-flex items-center gap-1"><ImageIcon className="size-3" aria-hidden="true" />{t('entryPhotos')}</span>
          </th>}
          {editable && <th scope="col" className="w-20 whitespace-nowrap border-l border-border/55 px-2 py-2.5 text-xs font-semibold">{copy.actions}</th>}
        </tr></thead>
        <tbody>{rows.map((row, index) => <tr key={row.id} className="border-t border-border-subtle bg-card">
          {numbered && <td className="px-2 py-2.5 align-middle text-muted-foreground">{index + 1}</td>}
          {tableFields.map(field => field.key === 'name'
            ? <th key={field.key} scope="row" className="min-w-32 max-w-60 px-2 py-2.5 text-sm font-semibold wrap-break-word md:px-3">{title(row)}</th>
            : <td key={field.key} className="max-w-56 px-2 py-2.5 align-middle wrap-break-word md:px-3">{cell(row, field)}</td>)}
          {numbered && <td className="px-3 py-2 align-middle">{photos(row)}</td>}
          {editable && <td className="px-2 py-1.5 align-middle"><RowActions row={row} edit={edit} /></td>}
        </tr>)}</tbody>
      </table>
    </div>
    {!custom && <ul className="grid min-w-0 gap-2.5 md:hidden">{rows.map(row => <li key={row.id} className="rounded-lg border border-border-subtle bg-card p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-bold wrap-break-word text-primary">{title(row)}</h3>
          {kind === 'ride' && row.values.mode && byKey.has('mode') &&
            <span className="mt-1 inline-flex rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-primary">{value(row, byKey.get('mode')!)}</span>}
        </div>
        {editable && <RowActions row={row} edit={edit} disclosure />}
      </div>
      {!!groupedKeys.length && <dl className="mt-2 grid grid-cols-2 gap-2 rounded-md bg-secondary/75 px-2.5">
        {groupedKeys.flatMap(key => { const field = byKey.get(key); return field ? [detail(row, field)] : [] })}
      </dl>}
      <dl className="mt-1 divide-y divide-border-subtle">{tableFields.filter(field => !['name', 'mode', ...groupedKeys].includes(field.key)).map(field => detail(row, field))}</dl>
      {numbered && photos(row, true)}
    </li>)}</ul>}
  </>
}
