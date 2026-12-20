import { useEffect, useRef, useSyncExternalStore } from 'react'
import { BedDouble, CalendarDays, CarFront, Settings2, Star, Table2, Users } from 'lucide-react'
import type { SectionId, Trip } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import { cn } from '@/shared/lib/utils'
import { Brand } from '@/shared/ui/brand'
import { Button } from '@/shared/ui/button'
import { resolveSection } from './sections'

function observeHash(notify: () => void) {
  window.addEventListener('hashchange', notify)
  return () => window.removeEventListener('hashchange', notify)
}

export function useActiveSection(trip: Trip) {
  const hash = useSyncExternalStore(observeHash, () => window.location.hash)
  return resolveSection(hash, trip.sections)
}

const icons = { itinerary: CalendarDays, members: Users, lodging: BedDouble, transport: CarFront, favorites: Star }

export function sectionLabel(trip: Trip, id: SectionId, t: ReturnType<typeof useLanguage>['t']) {
  switch (id) {
    case 'itinerary': case 'members': case 'lodging': case 'transport': case 'favorites':
      return t(id)
    default: return trip.sectionData.customSections.find(section => section.id === id)?.title ?? t('customEntryName')
  }
}

export function WorkspaceNavigation({ trip, active, mobile, manage }: {
  trip: Trip; active: SectionId; mobile?: boolean; manage?: (trigger: HTMLButtonElement) => void
}) {
  const { t } = useLanguage()
  const nav = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!mobile || !nav.current) return
    const current = nav.current.querySelector('[aria-current="page"]')
    const box = nav.current.getBoundingClientRect()
    const link = current?.getBoundingClientRect()
    if (link && link.left < box.left) nav.current.scrollLeft += link.left - box.left
    if (link && link.right > box.right) nav.current.scrollLeft += link.right - box.right
  }, [active, mobile])
  const links = <nav ref={nav} aria-label={t('navigation')} className={cn('grid gap-1.5', mobile && 'grid-flow-col auto-cols-[minmax(74px,1fr)] overflow-x-auto scroll-px-2')}>
    {trip.sections.filter(item => item.visible).map(({ id }) => {
      const Icon = id === 'itinerary' || id === 'members' || id === 'lodging' || id === 'transport' || id === 'favorites' ? icons[id] : Table2
      return <a key={id} href={'#' + id} aria-current={active === id ? 'page' : undefined}
        className={cn('flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring', mobile && 'flex-col justify-center gap-0.5 px-1 py-1 text-[11px] leading-none', active === id ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:bg-secondary/60')}>
        <Icon aria-hidden="true" className="size-4 shrink-0" /><span className={cn(mobile && "max-w-full truncate")}>{sectionLabel(trip, id, t)}</span>
      </a>
    })}
    {manage && <Button type="button" className={cn('min-h-11 justify-start', mobile && 'justify-center')} variant="ghost"
      aria-label={t('manageSections')} onClick={event => manage(event.currentTarget)}>
      <Settings2 aria-hidden="true" />{!mobile && t('manageSections')}
    </Button>}
  </nav>

  if (mobile) return <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-card px-2 pt-1 pb-[max(.25rem,env(safe-area-inset-bottom))] lg:hidden">{links}</div>

  return <aside className="sticky top-0 hidden h-dvh w-64 flex-col gap-5 overflow-y-auto border-r border-border/70 bg-card p-4 lg:flex">
    <div className="px-1 py-2"><Brand /></div>
    <div>
      <p className="mb-2 px-2 text-xs font-bold tracking-widest text-muted-foreground uppercase">{t('yourTrips')}</p>
      <a href="/" className="block rounded-md px-2 py-2 text-sm font-medium text-muted-foreground hover:bg-secondary">{t('backToTrips')}</a>
      <p className="rounded-lg bg-secondary px-3 py-2 text-sm font-semibold wrap-break-word">{trip.title}</p>
    </div>
    <div className="border-t border-border pt-4">{links}</div>
  </aside>
}
