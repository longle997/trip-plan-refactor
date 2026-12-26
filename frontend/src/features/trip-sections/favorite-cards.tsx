import type { ReactNode } from 'react'
import { EntryAttachments } from '@/features/attachments/trip-attachments'
import { favouriteActivityLocation, favouriteCountedActionLayout, placeSelectionKey, rowMapQuery } from '@/features/itinerary/favorite-import'
import { Banknote, CalendarDays, Clock3, ImagePlus, MapPin } from 'lucide-react'
import type { SectionEntry } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import { cn } from '@/shared/lib/utils'
import { Button } from '@/shared/ui/button'
import { RowActions, useRowPresentation, type EditRow } from './row-presentation'
import { sectionCopy } from './section-copy'

export function FavoriteCards({
  rows, kind, editable, edit, addPhoto, addToItinerary, pickingPoll, selectedKeys, onTogglePick,
}: {
  rows: SectionEntry[]
  kind: 'check-in' | 'food'
  editable: boolean
  edit: EditRow
  addPhoto?: EditRow
  addToItinerary?: (row: SectionEntry) => void
  pickingPoll?: boolean
  selectedKeys?: Set<string>
  onTogglePick?: (key: string) => void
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
      const selected = Boolean(pickingPoll && selectedKeys?.has(selectionKey))
      const mapQuery = rowMapQuery(row, !food)
      return <li key={row.id} className={cn(
        'grid min-w-0 content-start gap-3 rounded-xl border border-border-subtle bg-card p-3 md:max-w-72 md:p-4',
        selected && 'ring-2 ring-primary',
      )}>
        <div className="flex min-w-0 items-start justify-between gap-2">
          {!food && <div className="flex size-9 items-center justify-center rounded-lg bg-secondary text-primary"><MapPin className="size-4" aria-hidden="true" /></div>}
          {food && <div className="grid min-w-0 justify-items-start gap-1.5">
            <h3 className="text-sm font-bold wrap-break-word text-primary">{name}</h3>
            <span className={cn('rounded-full px-2 py-0.5 text-xs font-semibold',
              eaten === 'yes' ? 'bg-secondary text-primary' : 'bg-muted text-muted-foreground')}>
              {eaten === 'yes' ? copy.eaten : copy.uneaten}
            </span>
          </div>}
          {pickingPoll && editable && <label className="ml-auto flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={selected} aria-label={`${t('pickForPoll')}: ${name}`}
              onChange={() => onTogglePick?.(selectionKey)} />
          </label>}
          {editable && !pickingPoll && <div className="ml-auto shrink-0">
            <div className="md:hidden"><RowActions row={row} edit={edit} disclosure /></div>
            <div className="hidden md:block"><RowActions row={row} edit={edit} /></div>
          </div>}
        </div>
        {!food && <h3 className="text-sm font-bold wrap-break-word text-primary">{name}</h3>}
        {location && <p className="text-sm wrap-break-word text-muted-foreground">{location}</p>}
        {food ? <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          {price && <span className="inline-flex items-center gap-1"><Banknote className="size-3.5" aria-hidden="true" />{amount(price)}</span>}
          {opens && closes && <span className="inline-flex items-center gap-1"><Clock3 className="size-3.5" aria-hidden="true" />{clock(opens)} – {clock(closes)}</span>}
        </div> : fee && <div className="flex items-center gap-1.5 rounded-md border border-border-subtle bg-muted px-2 py-2 text-sm font-semibold">
          <Banknote className="size-4" aria-hidden="true" />{amount(fee)}
        </div>}
        <EntryAttachments targetId={row.id} title={name} emptyLabel={t('noPhotos')} />
        <FavoriteCountedActions
          name={name}
          mapNode={mapQuery ? map(mapQuery) : null}
          editable={editable && !pickingPoll}
          onAddPhotos={addPhoto ? trigger => addPhoto(row, trigger) : undefined}
          onAddItinerary={addToItinerary ? () => addToItinerary(row) : undefined}
        />
        <span className="sr-only">{favouriteActivityLocation(row, !food)}</span>
      </li>
    })}
  </ul>
}

function FavoriteCountedActions({ name, mapNode, editable, onAddPhotos, onAddItinerary }: {
  name: string
  mapNode: ReactNode
  editable: boolean
  onAddPhotos?: (trigger: HTMLButtonElement) => void
  onAddItinerary?: () => void
}) {
  const { t } = useLanguage()
  const photoButton = editable && onAddPhotos
    ? <Button type="button" variant="outline" size="sm" className="min-h-9 border-border-subtle bg-card px-2.5 text-xs"
        onClick={event => onAddPhotos(event.currentTarget)}>
        <ImagePlus className="size-3.5" aria-hidden="true" />{t('addPhotos')}
      </Button>
    : null
  const itineraryButton = editable && onAddItinerary
    ? <Button type="button" variant="outline" size="sm" className="min-h-9 border-border-subtle bg-card px-2.5 text-xs"
        onClick={onAddItinerary}>
        <CalendarDays className="size-3.5" aria-hidden="true" />{t('addToItinerary')}
      </Button>
    : null
  const counted = [mapNode, photoButton, itineraryButton].filter(Boolean)
  const layout = favouriteCountedActionLayout(counted.length)
  if (layout === 'none') return null
  if (layout === 'overflow') return <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle pt-2">
    {mapNode}
    <details className="relative">
      <summary className="flex min-h-9 cursor-pointer list-none items-center rounded-md border border-border-subtle bg-card px-2.5 text-xs font-medium [&::-webkit-details-marker]:hidden"
        aria-label={`${t('moreActions')} ${name}`}>{t('moreActions')}</summary>
      <div className="absolute right-0 z-[2] mt-1 grid min-w-max gap-1 rounded-lg border border-border-subtle bg-card p-1.5 shadow-md">
        {photoButton}
        {itineraryButton}
      </div>
    </details>
  </div>
  return <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle pt-2">{counted}</div>
}
