import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { BedDouble, CalendarDays, CarFront, Coins, ClipboardCheck, ChevronRight, MapPin, Star, Table2, Users } from 'lucide-react'
import type { SectionId, Trip } from '@/shared/lib/contracts'
import { useLanguage } from '@/shared/lib/i18n'
import { cn } from '@/shared/lib/utils'
import { Brand } from '@/shared/ui/brand'
import { CreateTripDialog } from '@/features/trips/create-trip-dialog'
import { useSession } from '@/features/session/session-provider'
import { otherRecentTrips, rememberRecentTrip, type RecentTrip } from './recent-trips'
import { resolveSection } from './sections'
import { sectionHash } from '@/features/sharing/share-link'

function observeHash(notify: () => void) {
  window.addEventListener('hashchange', notify)
  return () => window.removeEventListener('hashchange', notify)
}

function useHash() {
  return useSyncExternalStore(observeHash, () => window.location.hash)
}

export function useActiveSection(trip: Trip) {
  return resolveSection(useHash(), trip.sections)
}

const icons = { itinerary: CalendarDays, members: Users, expenses: Coins, polls: ClipboardCheck, lodging: BedDouble, transport: CarFront, favorites: Star }

export function sectionLabel(trip: Trip, id: SectionId, t: ReturnType<typeof useLanguage>['t']) {
  switch (id) {
    case 'itinerary': case 'members': case 'expenses': case 'polls': case 'lodging': case 'transport': case 'favorites':
      return t(id)
    default: return trip.sectionData.customSections.find(section => section.id === id)?.title ?? t('customEntryName')
  }
}

export function WorkspaceNavigation({ trip, active, mobile }: { trip: Trip; active: SectionId; mobile?: boolean }) {
  const { t } = useLanguage()
  const { state: session, userId } = useSession()
  const nav = useRef<HTMLElement>(null)
  const hash = useHash()
  const [overflow, setOverflow] = useState(false)
  const [recent, setRecent] = useState<RecentTrip[]>([])
  const visibleCount = trip.sections.filter(item => item.visible).length
  const signedIn = session.status === 'ready' && session.data.signedIn

  useEffect(() => {
    if (!userId || trip.access === 'viewer') return
    setRecent(otherRecentTrips(rememberRecentTrip(userId, { id: trip.id, title: trip.title }), trip.id))
  }, [userId, trip.id, trip.title, trip.access])

  useEffect(() => {
    const dock = nav.current
    if (!mobile || !dock) return
    function measure() {
      if (dock) setOverflow(dock.scrollWidth - dock.clientWidth - dock.scrollLeft > 1)
    }
    const current = dock.querySelector('[aria-current="page"]')
    const box = dock.getBoundingClientRect()
    const link = current?.getBoundingClientRect()
    if (link && link.left < box.left) dock.scrollLeft += link.left - box.left
    if (link && link.right > box.right) dock.scrollLeft += link.right - box.right
    measure()
    dock.addEventListener('scroll', measure, { passive: true })
    const resize = new ResizeObserver(measure)
    resize.observe(dock)
    return () => {
      dock.removeEventListener('scroll', measure)
      resize.disconnect()
    }
  }, [active, mobile, visibleCount])

  const links = <nav ref={nav} aria-label={t('navigation')}
    className={cn('grid gap-1', mobile && 'h-[calc(var(--workspace-dock-height)-1px)] grid-flow-col auto-cols-[20%] gap-0 overflow-x-auto overscroll-x-contain snap-x snap-proximity [scrollbar-width:none]')}>
    {trip.sections.filter(item => item.visible).map(({ id }) => {
      const Icon = id === 'itinerary' || id === 'members' || id === 'expenses' || id === 'polls' || id === 'lodging' || id === 'transport' || id === 'favorites' ? icons[id] : Table2
      return <a key={id} href={sectionHash(id, hash)} aria-current={active === id ? 'page' : undefined}
        className={cn('flex min-w-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
          mobile ? 'snap-start flex-col justify-center gap-1 px-1 py-1 text-[11px] leading-none' : 'min-h-10',
          active === id ? 'bg-secondary font-bold text-foreground' : 'text-muted-foreground hover:bg-secondary/60')}>
        <Icon aria-hidden="true" className="size-[18px] shrink-0 text-foreground" />
        <span className={mobile ? 'max-w-full truncate' : 'min-w-0 wrap-break-word'}>{sectionLabel(trip, id, t)}</span>
      </a>
    })}
  </nav>

  if (mobile) return <div className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
    {links}
    {overflow && <span aria-hidden="true" className="pointer-events-none absolute top-0 right-0 grid h-[calc(var(--workspace-dock-height)-1px)] w-5 place-items-center bg-gradient-to-l from-card to-transparent">
      <ChevronRight className="size-3.5 text-muted-foreground" />
    </span>}
  </div>

  return <aside className="sticky top-0 hidden h-dvh w-64 flex-col gap-6 overflow-y-auto border-r border-border/70 bg-card px-4 pt-4 pb-2 lg:flex">
    <div className="px-2 py-2"><Brand workspace /></div>
    <div>
      <p className="mb-2 px-2 text-[11px] font-bold tracking-wider text-muted-foreground uppercase">{t('yourTrips')}</p>
      <p className="flex min-h-10 min-w-0 items-center gap-2.5 rounded-lg bg-secondary px-3 py-2 text-sm font-bold">
        <MapPin className="size-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 wrap-break-word">{trip.title}</span>
      </p>
      {signedIn && recent.map(item => <a key={item.id} href={'/trips/' + encodeURIComponent(item.id)}
        className="mt-1 flex min-h-10 min-w-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-muted-foreground hover:bg-secondary/60">
        <MapPin className="size-4 shrink-0" aria-hidden="true" />
        <span className="min-w-0 wrap-break-word">{item.title}</span>
      </a>)}
    </div>
    <div className="border-t border-border/65 pt-4">
      <p className="mb-2 px-2 text-[11px] font-bold tracking-wider text-muted-foreground uppercase">{t('thisTrip')}</p>
      {links}
    </div>
    <div className="mt-auto grid gap-3 pt-3">
      {signedIn && <div className="[&>button]:w-full [&>button]:justify-start [&>button]:border [&>button]:border-dashed [&>button]:border-border-subtle [&>button]:bg-card [&>button]:text-primary [&>button:hover]:bg-secondary">
        <CreateTripDialog />
      </div>}
      <p className="flex min-h-10 items-center gap-2 rounded-lg border border-border/65 bg-background px-3 py-2 text-xs text-muted-foreground">
        <span className="size-2 rounded-full bg-primary/60" aria-hidden="true" />{t('workspaceLoaded')}
      </p>
    </div>
  </aside>
}
