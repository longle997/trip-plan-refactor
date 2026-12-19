import { ArrowUpRight, CalendarDays, MapPin } from 'lucide-react'
import cover from '@/shared/assets/dalat-cover.png'
import { tripApi } from '@/shared/lib/api'
import { formatDate } from '@/shared/lib/dates'
import { useLanguage } from '@/shared/lib/i18n'
import { useResource } from '@/shared/lib/use-resource'
import { Brand } from '@/shared/ui/brand'
import { Card, CardContent } from '@/shared/ui/card'
import { LanguagePicker } from '@/shared/ui/language-picker'
import { ErrorState, Loading } from '@/shared/ui/load-state'
import { CreateTripDialog } from './create-trip-dialog'
import { SessionButton } from '@/features/session/session-button'
import { useSession } from '@/features/session/session-provider'

function HomePreview() {
  const { t } = useLanguage()
  return <Card className="overflow-hidden gap-0 rounded-2xl p-0">
    <div className="relative isolate flex min-h-44 items-end bg-cover bg-center px-5 py-4 sm:min-h-54"
      style={{ backgroundImage: 'linear-gradient(180deg,transparent,#122e2390),url(' + cover + ')' }}>
      <div className="text-white">
        <p className="text-sm font-semibold">{t('coverPlace')}</p>
        <h2 className="mt-1 text-xl font-bold sm:text-2xl">{t('coverTitle')}</h2>
      </div>
    </div>
    <CardContent className="grid gap-3 p-4 sm:p-5">
      <p className="text-sm font-medium text-muted-foreground">{t('coverPreview')}</p>
      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3 text-sm">
        <span className="rounded-md bg-secondary px-2 py-1 font-semibold">{t('previewMorning')}</span>
        <span>{t('previewActivity1')}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3 text-sm">
        <span className="rounded-md bg-muted px-2 py-1 font-semibold">{t('previewAfternoon')}</span>
        <span>{t('previewActivity2')}</span>
      </div>
    </CardContent>
  </Card>
}

function TripList() {
  const { t, locale } = useLanguage()
  const { state, retry } = useResource(tripApi.list)
  return <section id="trips" aria-labelledby="trips-heading" className="mb-12 rounded-2xl border border-border bg-card p-5 shadow-xs sm:p-7">
    <h2 id="trips-heading" className="mb-4 text-2xl font-bold tracking-tight">{t('yourTrips')}</h2>
    {state.status === 'loading' && <Loading />}
    {state.status === 'error' && <ErrorState message="requestError" retry={retry} />}
    {state.status === 'ready' && (!state.data.length
      ? <p className="text-sm text-muted-foreground">{t('noTrips')}</p>
      : <ul className="grid gap-3 md:grid-cols-2">{state.data.map(trip => <li key={trip.id}>
        <a href={'/trips/' + encodeURIComponent(trip.id)} className="group flex min-w-0 items-start gap-3 rounded-xl border border-border p-4 transition-colors hover:bg-secondary">
          <CalendarDays aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
          <span className="min-w-0 flex-1">
            <strong className="block wrap-break-word">{trip.title}</strong>
            <span className="mt-1 block text-sm text-muted-foreground">{formatDate(trip.startDate, locale)} · {formatDate(trip.endDate, locale)}</span>
          </span>
          <ArrowUpRight aria-hidden="true" className="size-4 shrink-0" />
        </a>
      </li>)}</ul>)}
  </section>
}

export function HomePage() {
  const { t } = useLanguage()
  const { state } = useSession()
  const signedIn = state.status === 'ready' && state.data.signedIn
  return <>
    <header className="border-b border-border/70 bg-card">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6 sm:py-4">
        <Brand />
        <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-4">
          {signedIn && <a href="#trips" className="hidden text-sm font-semibold text-muted-foreground hover:text-foreground sm:inline">{t('yourTrips')}</a>}
          <LanguagePicker />
          <SessionButton />
        </div>
      </div>
    </header>
    <main className="mx-auto max-w-6xl px-4 sm:px-6">
      <section className="grid items-center gap-7 py-9 md:grid-cols-[1fr_1fr] md:gap-12 md:py-17">
        <div className="grid justify-items-start gap-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1.5 text-sm font-semibold text-secondary-foreground">
            <MapPin aria-hidden="true" className="size-4" />{t('homeKicker')}
          </span>
          <h1 className="max-w-[15ch] text-4xl leading-[1.08] font-bold tracking-tight sm:text-5xl">{t('homeTitle')}</h1>
          <p className="max-w-prose text-base leading-relaxed text-muted-foreground">{t('homeDescription')}</p>
          {signedIn ? <div className="grid w-full gap-3 pt-1 sm:flex sm:w-auto sm:flex-wrap">
            <CreateTripDialog />
            <a href="#trips" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-input bg-card px-4 text-sm font-semibold hover:bg-secondary">
              {t('seeTrips')} <ArrowUpRight aria-hidden="true" className="size-4" />
            </a>
          </div> : state.status === 'ready' ? <div className="grid gap-1 text-sm text-muted-foreground">
            <p className="font-semibold text-foreground">{t('localDemo')}</p>
            <p>{t('signInToPlan')}</p>
          </div> : state.status === 'loading' ? <Loading /> : <ErrorState message="requestError" />}
        </div>
        <HomePreview />
      </section>
      {signedIn && <TripList />}
    </main>
  </>
}
