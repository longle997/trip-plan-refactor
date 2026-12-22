import { ArrowRight, Link2 } from 'lucide-react'
import cover from '@/shared/assets/dalat-cover.png'
import { tripApi } from '@/shared/lib/api'
import type { ListedTrip } from '@/shared/lib/contracts'
import { parseDate } from '@/shared/lib/dates'
import { useLanguage } from '@/shared/lib/i18n'
import { useResource } from '@/shared/lib/use-resource'
import { Button } from '@/shared/ui/button'
import { ErrorState, Loading } from '@/shared/ui/load-state'
import { CreateTripDialog } from './create-trip-dialog'
import { OpenSharedTrip, sharedTripField } from './open-shared-trip'

function DashboardTrip({ trip }: { trip: ListedTrip }) {
  const { t, locale } = useLanguage()
  const start = trip.startDate ? parseDate(trip.startDate) : null
  const date = start ? new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(start) : trip.startDate
  return <li className="min-w-0">
    <a href={'/trips/' + encodeURIComponent(trip.id)}
      className="group relative grid min-h-31 grid-cols-[5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1 min-[375px]:max-sm:grid-cols-[5rem_auto_minmax(0,1fr)] overflow-hidden rounded-xl border border-border/60 bg-card p-3 transition-colors hover:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:block sm:p-0">
      <img src={cover} alt="" className="size-20 rounded-lg object-cover max-[374px]:row-span-2 sm:h-40 sm:w-full sm:rounded-none" />
      <span className="w-fit rounded-full border border-border/70 bg-card px-2.5 py-1 text-center text-[11px] leading-tight font-semibold sm:absolute sm:top-3 sm:right-3">
        {t(trip.access === 'owner' ? 'tripOwnerBadge' : 'tripEditorBadge')}
      </span>
      <div className="min-w-0 space-y-1.5 sm:p-4 sm:pb-6">
        <h3 className="wrap-break-word font-bold sm:text-xl">{trip.title}</h3>
        <p className="text-sm text-muted-foreground">{trip.startDate ? <time dateTime={trip.startDate}>{date}</time> : t('noDate')}</p>
        <span className="flex items-center gap-2 text-sm font-semibold">{t('openItinerary')} <ArrowRight aria-hidden="true" className="size-4" /></span>
      </div>
    </a>
  </li>
}

function TripList() {
  const { t, locale } = useLanguage()
  const { state, retry } = useResource(tripApi.list)
  const count = state.status === 'ready' ? state.data.length : null
  return <section id="trips" aria-labelledby="trips-heading">
    <div className="mb-4 flex flex-wrap items-baseline gap-x-2 gap-y-1">
      <h2 id="trips-heading" className="text-2xl font-bold tracking-tight">{t('yourTrips')}</h2>
      {count !== null && <span className="text-sm text-muted-foreground">{new Intl.NumberFormat(locale).format(count)} {t(count === 1 ? 'tripCountSingle' : 'tripCountMany')}</span>}
    </div>
    {state.status === 'loading' && <Loading />}
    {state.status === 'error' && <ErrorState message="requestError" retry={retry} />}
    {state.status === 'ready' && (!state.data.length
      ? <p className="rounded-xl border border-border/60 bg-card p-5 text-sm text-muted-foreground">{t('noTrips')}</p>
      : <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{state.data.map(trip => <DashboardTrip key={trip.id} trip={trip} />)}</ul>)}
  </section>
}

export function TripDashboard() {
  const { t } = useLanguage()
  return <main className="mx-auto grid max-w-6xl gap-8 px-4 pt-6 pb-5 sm:px-8 sm:pt-8">
    <section aria-labelledby="welcome-title"
      className="grid gap-8 rounded-2xl border border-border/40 bg-secondary p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-5 md:px-8 md:py-6">
      <div>
        <h1 id="welcome-title" className="text-2xl leading-tight font-bold tracking-tight">{t('dashboardWelcome')}</h1>
        <p className="mt-0.5 text-muted-foreground">{t('dashboardIntro')}</p>
      </div>
      <div className="grid grid-cols-2 gap-3 md:flex md:flex-wrap">
        <CreateTripDialog triggerClassName="min-w-0 gap-1.5 px-1 text-xs sm:px-5 sm:text-sm md:min-w-42" />
        <Button asChild variant="outline" className="min-h-11 min-w-0 gap-1.5 border-border bg-card px-1 text-xs sm:px-5 sm:text-sm md:min-w-42">
          <a href={'#' + sharedTripField}><Link2 aria-hidden="true" />{t('openTrip')}</a>
        </Button>
      </div>
    </section>
    <TripList />
    <OpenSharedTrip />
  </main>
}
