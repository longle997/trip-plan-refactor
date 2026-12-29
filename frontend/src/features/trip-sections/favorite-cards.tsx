import { EntryAttachments } from '@/features/attachments/trip-attachments'
import { Banknote, Clock3, MapPin } from 'lucide-react'
import type { SectionEntry } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import { cn } from '@/shared/lib/utils'
import { FavoriteCountedActions } from './favorite-actions'
import { displayOrEmpty, nextEatenStatus } from './favorite-display'
import { favoriteMapQuery, placeSelectionKey, type FavoriteKind } from './favorite-import'
import { RowActions, useRowPresentation, type EditRow } from './row-presentation'
import { sectionCopy } from './section-copy'

export function FavoriteCards({ rows, kind, editable, edit, addPhoto, addToItinerary, votePicker = false, selectedKeys, onToggleSelect, onToggleEaten }: {
  rows: SectionEntry[]; kind: FavoriteKind; editable: boolean; edit: EditRow
  addPhoto?: (row: SectionEntry, trigger: HTMLElement) => void
  addToItinerary?: (row: SectionEntry) => void
  votePicker?: boolean
  selectedKeys?: Set<string>
  onToggleSelect?: (row: SectionEntry) => void
  onToggleEaten?: (row: SectionEntry, eaten: 'yes' | 'no') => void
}) {
  const { language, t } = useLanguage()
  const copy = sectionCopy[language]
  const { title, map, amount, clock } = useRowPresentation()
  const food = kind === 'food'
  return <ul aria-label={t(food ? 'foodTab' : 'checkInTab')}
    className="grid min-w-0 gap-3 md:grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))]">
    {rows.map(row => {
      const { location, price, fee, eaten, opens, closes } = row.values
      const name = title(row)
      const selectionKey = placeSelectionKey(kind, row.id)
      const selected = votePicker && selectedKeys?.has(selectionKey)
      const mapQuery = favoriteMapQuery(row)
      return <li key={row.id} className={cn(
        'grid min-w-0 content-start gap-3 rounded-xl border border-border-subtle bg-card p-3 md:max-w-72 md:p-4',
        selected && 'border-primary/45 bg-secondary/50',
      )}>
        <div className="flex min-w-0 items-start justify-between gap-2">
          {!food && <div className="flex size-9 items-center justify-center rounded-lg bg-secondary text-primary"><MapPin className="size-4" aria-hidden="true" /></div>}
          {food && <div className="grid min-w-0 justify-items-start gap-1.5">
            <h3 className="text-sm font-bold wrap-break-word text-primary">{name}</h3>
            {editable && onToggleEaten
              ? <label className={cn('inline-flex min-h-8 items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold',
                eaten === 'yes' ? 'bg-secondary text-primary' : 'bg-muted text-muted-foreground')}>
                <input type="checkbox" className="size-3.5 accent-primary" checked={eaten === 'yes'}
                  aria-label={`${copy.eaten} ${name}`}
                  onChange={() => onToggleEaten(row, nextEatenStatus(eaten))} />
                <span>{eaten === 'yes' ? copy.eaten : copy.uneaten}</span>
              </label>
              : <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold',
                eaten === 'yes' ? 'bg-secondary text-primary' : 'bg-muted text-muted-foreground')}>
                {eaten === 'yes' ? copy.eaten : copy.uneaten}
              </span>}
          </div>}
          {votePicker && editable && onToggleSelect
            ? <label className="inline-flex min-h-9 items-center">
              <input type="checkbox" className="size-[18px] accent-primary" checked={Boolean(selected)}
                aria-label={`${t('pickForPoll')}: ${name}`} onChange={() => onToggleSelect(row)} />
            </label>
            : editable && <div className="ml-auto shrink-0">
              <div className="md:hidden"><RowActions row={row} edit={edit} disclosure /></div>
              <div className="hidden md:block"><RowActions row={row} edit={edit} /></div>
            </div>}
        </div>
        {!food && <h3 className="text-sm font-bold wrap-break-word text-primary">{name}</h3>}
        {location && <p className="text-sm wrap-break-word text-muted-foreground">{location}</p>}
        {food ? <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1"><Banknote className="size-3.5" aria-hidden="true" />{displayOrEmpty(price ? amount(price) : '', t('noPrice'))}</span>
          <span className="inline-flex items-center gap-1"><Clock3 className="size-3.5" aria-hidden="true" />{opens && closes ? <>{clock(opens)} – {clock(closes)}</> : t('noHours')}</span>
        </div> : <div className="flex items-center gap-1.5 rounded-md border border-border-subtle bg-muted px-2 py-2 text-sm font-semibold">
          <Banknote className="size-4" aria-hidden="true" />{displayOrEmpty(fee ? amount(fee) : '', t('noAdmissionFee'))}
        </div>}
        <EntryAttachments targetId={row.id} title={name} wide emptyLabel={t('noPhotos')} />
        {(mapQuery || (editable && addPhoto && addToItinerary)) && <div className="border-t border-border-subtle pt-2">
          <FavoriteCountedActions name={name} mapLink={mapQuery ? map(mapQuery) : null}
            editable={editable && Boolean(addPhoto && addToItinerary)}
            onAddPhotos={trigger => addPhoto?.(row, trigger)}
            onAddItinerary={() => addToItinerary?.(row)} />
        </div>}
      </li>
    })}
  </ul>
}
