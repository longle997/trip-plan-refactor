import { Link2, MapPin, Plus, Share2, Users } from 'lucide-react'
import { AuthDialog } from '@/features/session/auth-dialog'
import { SessionButton } from '@/features/session/session-button'
import { useSession } from '@/features/session/session-provider'
import cover from '@/shared/assets/dalat-cover.png'
import { useLanguage } from '@/shared/lib/i18n'
import { Brand } from '@/shared/ui/brand'
import { Button } from '@/shared/ui/button'
import { Card, CardContent } from '@/shared/ui/card'
import { LanguagePicker } from '@/shared/ui/language-picker'
import { ErrorState, Loading } from '@/shared/ui/load-state'
import { OpenSharedTrip, sharedTripField } from './open-shared-trip'
import { TripDashboard } from './trip-dashboard'

function HomePreview() {
  const { t } = useLanguage()
  return <Card id="trip-preview" className="overflow-hidden gap-0 rounded-2xl border border-border/70 p-0 shadow-xs ring-0">
    <div className="relative isolate flex min-h-40 items-end bg-cover bg-center px-4 py-4 md:min-h-64"
      style={{ backgroundImage: 'linear-gradient(180deg,transparent 40%,#122e23cc),url(' + cover + ')' }}>
      <div className="flex w-full items-center justify-between gap-2 text-white">
        <div>
          <p className="text-xs font-semibold tracking-wide uppercase">{t('coverPlace')}</p>
          <h2 className="mt-1 text-base font-bold sm:text-xl">{t('coverTitle')}</h2>
        </div>
        <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-card px-2.5 py-1 text-xs font-semibold text-primary">
          <Users aria-hidden="true" className="size-3.5" />{t('sampleGroupSize')}
        </span>
      </div>
    </div>
    <CardContent className="grid gap-2 p-4 text-sm">
      <p className="border-b border-border/70 pb-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{t('coverPreview')}</p>
      <div className="grid grid-cols-[6.1rem_minmax(0,1fr)] items-start gap-2.5">
        <span className="rounded-lg bg-secondary px-1.5 py-1 text-center text-xs font-semibold">{t('previewMorning')}</span>
        <span>{t('previewActivity1')}</span>
      </div>
      <div className="grid grid-cols-[6.1rem_minmax(0,1fr)] items-start gap-2.5">
        <span className="rounded-lg bg-amber-50 px-1.5 py-1 text-center text-xs font-semibold text-amber-950">{t('previewAfternoon')}</span>
        <span>{t('previewActivity2')}</span>
      </div>
    </CardContent>
  </Card>
}

function PublicHome() {
  const { t } = useLanguage()
  const { state } = useSession()
  return <main className="mx-auto grid max-w-6xl gap-8 px-4 pt-6 pb-7 sm:px-8 sm:gap-12 sm:pt-8">
    <section className="grid items-start gap-8 md:grid-cols-2">
      <div className="grid justify-items-start gap-4">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
          <MapPin aria-hidden="true" className="size-4" />{t('homeKicker')}
        </span>
        <h1 className="max-w-[16ch] font-serif text-4xl leading-[1.12] font-bold md:text-[3.25rem] md:leading-[1.08]">{t('homeTitle')}</h1>
        <p className="max-w-prose leading-relaxed text-muted-foreground">{t('homeDescription')}</p>
        {state.status === 'ready' ? <div className="grid w-full grid-cols-2 gap-3 sm:flex sm:w-auto">
          <AuthDialog trigger={<Button className="min-h-11 min-w-0 gap-1.5 px-1 text-xs font-semibold sm:min-w-42 sm:px-5 sm:text-sm">
            <Plus aria-hidden="true" />{t('createTrip')}
          </Button>} />
          <Button asChild variant="outline" className="min-h-11 min-w-0 gap-1.5 border-border bg-card px-1 text-xs font-semibold sm:min-w-42 sm:px-5 sm:text-sm">
            <a href={'#' + sharedTripField}><Link2 aria-hidden="true" />{t('openTrip')}</a>
          </Button>
        </div> : state.status === 'loading' ? <Loading /> : <ErrorState message="requestError" />}
        <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
          <li className="flex items-center gap-2"><Share2 aria-hidden="true" className="size-4 text-primary" />{t('landingViewLink')}</li>
          <li className="flex items-center gap-2"><Users aria-hidden="true" className="size-4 text-primary" />{t('landingAccountSync')}</li>
        </ul>
      </div>
      <HomePreview />
    </section>
    <OpenSharedTrip quick />
  </main>
}

export function HomePage() {
  const { t } = useLanguage()
  const { state, userId } = useSession()
  const signedIn = state.status === 'ready' && state.data.signedIn
  return <>
    <header className="border-b border-border/55 bg-card md:bg-background">
      <div className="mx-auto flex min-h-14 max-w-6xl items-center justify-between gap-x-3 px-4 py-1 sm:min-h-16 sm:px-8">
        <div className="flex items-center gap-4">
          <Brand compact />
          <nav className="hidden items-center gap-5 text-sm font-semibold text-muted-foreground md:flex">
            <a href={signedIn ? '#trips' : '#trip-preview'} className="hover:text-foreground">{t(signedIn ? 'yourTrips' : 'coverPreview')}</a>
            <a href={'#' + sharedTripField} className="hover:text-foreground">{t('fromLink')}</a>
          </nav>
        </div>
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          <LanguagePicker compact />
          <SessionButton />
        </div>
      </div>
    </header>
    {signedIn ? <TripDashboard key={userId} /> : <PublicHome />}
  </>
}
