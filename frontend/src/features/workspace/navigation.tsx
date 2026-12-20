import { useSyncExternalStore } from 'react'
import { CalendarDays, Settings2, Users } from 'lucide-react'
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

const icons = { itinerary: CalendarDays, members: Users }

export function WorkspaceNavigation({ trip, active, mobile, manage }: {
  trip: Trip; active: SectionId; mobile?: boolean; manage?: (trigger: HTMLButtonElement) => void
}) {
  const { t } = useLanguage()
  const links = <nav aria-label={t('navigation')} className={cn('grid gap-1.5', mobile && 'grid-flow-col auto-cols-fr')}>
    {trip.sections.filter(item => item.visible).map(({ id }) => {
      const Icon = icons[id]
      return <a key={id} href={'#' + id} aria-current={active === id ? 'page' : undefined}
        className={cn('flex min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring', mobile && 'justify-center px-1.5 text-xs', active === id ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:bg-secondary/60')}>
        <Icon aria-hidden="true" className="size-4 shrink-0" />{t(id)}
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
