import { CalendarPlus, ImagePlus } from 'lucide-react'
import type { ReactNode } from 'react'
import { useLanguage } from '@/shared/lib/i18n'
import { cn } from '@/shared/lib/utils'
import { favoriteCountedActionLayout } from './favorite-import'

const chip = 'inline-flex min-h-11 items-center gap-1 rounded-md border border-border-subtle px-2 text-xs font-medium hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring md:min-h-9'

export function FavoriteCountedActions({
  name, mapLink, editable, onAddPhotos, onAddItinerary,
}: {
  name: string
  mapLink: ReactNode
  editable: boolean
  onAddPhotos: (trigger: HTMLElement) => void
  onAddItinerary: () => void
}) {
  const { t } = useLanguage()
  const photoButton = editable
    ? <button type="button" className={chip} onClick={event => onAddPhotos(event.currentTarget)}>
      <ImagePlus className="size-3.5" aria-hidden="true" />{t('addEntryPhoto')}
    </button>
    : null
  const itineraryButton = editable
    ? <button type="button" className={chip} onClick={onAddItinerary}>
      <CalendarPlus className="size-3.5" aria-hidden="true" />{t('addToItinerary')}
    </button>
    : null
  const counted = [mapLink, photoButton, itineraryButton].filter(Boolean)
  const layout = favoriteCountedActionLayout(counted.length)
  if (layout === 'none') return null
  const item = 'min-w-0'
  return <div className={cn('flex w-full flex-wrap items-center gap-2 [&_a]:min-h-11 [&_a]:justify-center md:[&_a]:min-h-9',
    layout === 'single' && '[&>*]:w-full [&>*]:justify-center [&_a]:w-full [&_button]:w-full',
    layout === 'pair' && '[&>*]:flex [&>*]:min-w-0 [&>*]:flex-1 [&>*]:justify-center [&_a]:w-full [&_button]:w-full',
    layout === 'overflow' && 'justify-between gap-3')}>
    {layout === 'overflow'
      ? <>
        {mapLink}
        <details className="relative">
          <summary className={cn(chip, 'cursor-pointer list-none [&::-webkit-details-marker]:hidden')}
            aria-label={t('moreActions') + ': ' + name}>{t('moreActions')}</summary>
          <div className="absolute right-0 bottom-[calc(100%+6px)] z-20 grid min-w-52 gap-1.5 rounded-lg border border-border-subtle bg-card p-2 shadow-md [&>button]:w-full [&>button]:justify-start"
            onClick={event => {
              const details = event.currentTarget.parentElement
              if (event.target instanceof HTMLElement && event.target.closest('button') && details instanceof HTMLDetailsElement) details.open = false
            }}>
            {photoButton}
            {itineraryButton}
          </div>
        </details>
      </>
      : counted.map((node, index) => <span key={index} className={cn(item, 'flex')}>{node}</span>)}
  </div>
}
